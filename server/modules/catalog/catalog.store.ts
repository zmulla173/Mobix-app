import crypto from 'node:crypto';
import { MOCK_BANNERS, MOCK_PHONES } from '../../../src/data/mockCatalog.ts';
import type { BannerItem, ListingStatus, PhoneListing } from '../../../src/types/domain.ts';

export interface ListingRecord {
  phone: PhoneListing;
  moderationNote: string | null;
}

/**
 * In-memory catalogue, banner, and atomic stock-lock store for Stages 7-12.
 * Stage 13 replaces this with transactional PostgreSQL queries.
 */
export class CatalogStore {
  private readonly records = new Map<string, ListingRecord>();
  private readonly banners: BannerItem[];

  constructor() {
    this.banners = MOCK_BANNERS.map((b) => ({ ...b }));
    this.reset();
  }

  reset(): void {
    this.records.clear();
    for (const phone of MOCK_PHONES) {
      this.records.set(phone.id, {
        phone: { ...phone, isMockData: true },
        moderationNote: null,
      });
    }
  }

  listAvailable(): PhoneListing[] {
    return Array.from(this.records.values())
      .filter((entry) => entry.phone.status === 'available' && entry.phone.stockQty > 0)
      .map((entry) => entry.phone);
  }

  listAll(): PhoneListing[] {
    return Array.from(this.records.values()).map((entry) => entry.phone);
  }

  listPendingModeration(): ListingRecord[] {
    return Array.from(this.records.values()).filter(
      (entry) => entry.phone.status === 'pending_review'
    );
  }

  getById(id: string): ListingRecord | null {
    return this.records.get(id) ?? null;
  }

  getBySlug(slug: string): ListingRecord | null {
    for (const entry of this.records.values()) {
      if (entry.phone.slug === slug) return entry;
    }
    return null;
  }

  listBanners(): BannerItem[] {
    return this.banners.filter((b) => b.isActive);
  }

  create(
    input: Omit<PhoneListing, 'id' | 'slug' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): ListingRecord {
    const id = input.id ?? `phn_${crypto.randomUUID()}`;
    const slugBase = `${input.brand}-${input.model}-${input.storageGb}gb`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const now = new Date().toISOString();
    const record: ListingRecord = {
      phone: {
        ...input,
        id,
        slug: `${slugBase}-${id.slice(-6)}`,
        createdAt: now,
        updatedAt: now,
      },
      moderationNote: null,
    };
    this.records.set(id, record);
    return record;
  }

  update(
    id: string,
    patch: Partial<
      Pick<
        PhoneListing,
        | 'title'
        | 'conditionGrade'
        | 'price'
        | 'stockQty'
        | 'battery'
        | 'warranty'
        | 'specs'
        | 'color'
        | 'status'
      >
    >
  ): ListingRecord | null {
    const existing = this.records.get(id);
    if (!existing) return null;
    const updated: ListingRecord = {
      ...existing,
      phone: {
        ...existing.phone,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    };
    this.records.set(id, updated);
    return updated;
  }

  moderate(
    id: string,
    status: Extract<ListingStatus, 'available' | 'rejected'>,
    note: string | null
  ): ListingRecord | null {
    const existing = this.records.get(id);
    if (!existing) return null;
    const updated: ListingRecord = {
      phone: {
        ...existing.phone,
        status,
        updatedAt: new Date().toISOString(),
      },
      moderationNote: note,
    };
    this.records.set(id, updated);
    return updated;
  }

  archive(id: string): ListingRecord | null {
    return this.update(id, { status: 'archived' });
  }

  /**
   * Atomic single-threaded lock helpers (mirrored by DB transactions in Stage 13).
   * Prevents one unique phone from being reserved or sold twice.
   */
  tryReserve(id: string): boolean {
    const entry = this.records.get(id);
    if (!entry) return false;
    if (entry.phone.status !== 'available' || entry.phone.stockQty <= 0) return false;
    entry.phone = {
      ...entry.phone,
      status: 'reserved',
      stockQty: entry.phone.stockQty - 1,
      updatedAt: new Date().toISOString(),
    };
    return true;
  }

  tryMarkSold(id: string, fromReserved = false): boolean {
    const entry = this.records.get(id);
    if (!entry) return false;
    if (fromReserved) {
      if (entry.phone.status !== 'reserved') return false;
      entry.phone = { ...entry.phone, status: 'sold', updatedAt: new Date().toISOString() };
      return true;
    }
    if (entry.phone.status !== 'available' || entry.phone.stockQty <= 0) return false;
    const nextQty = entry.phone.stockQty - 1;
    entry.phone = {
      ...entry.phone,
      stockQty: nextQty,
      status: nextQty === 0 ? 'sold' : 'available',
      updatedAt: new Date().toISOString(),
    };
    return true;
  }

  releaseHold(id: string): boolean {
    const entry = this.records.get(id);
    if (!entry) return false;
    if (entry.phone.status !== 'reserved' && entry.phone.status !== 'sold') return false;
    entry.phone = {
      ...entry.phone,
      status: 'available',
      stockQty: entry.phone.stockQty + 1,
      updatedAt: new Date().toISOString(),
    };
    return true;
  }

  /**
   * Quantity-aware atomic hold for Stage 8 order creation.
   * Transitions status to 'reserved' only when remaining stock hits 0.
   */
  tryHoldQuantity(id: string, qty: number): boolean {
    if (!Number.isInteger(qty) || qty <= 0) return false;
    const entry = this.records.get(id);
    if (!entry) return false;
    if (entry.phone.status !== 'available' || entry.phone.stockQty < qty) return false;
    const nextQty = entry.phone.stockQty - qty;
    entry.phone = {
      ...entry.phone,
      stockQty: nextQty,
      status: nextQty === 0 ? 'reserved' : 'available',
      updatedAt: new Date().toISOString(),
    };
    return true;
  }

  finalizeHeldQuantity(id: string): boolean {
    const entry = this.records.get(id);
    if (!entry) return false;
    if (entry.phone.status === 'reserved' && entry.phone.stockQty === 0) {
      entry.phone = {
        ...entry.phone,
        status: 'sold',
        updatedAt: new Date().toISOString(),
      };
    }
    return true;
  }

  releaseHeldQuantity(id: string, qty: number): boolean {
    if (!Number.isInteger(qty) || qty <= 0) return false;
    const entry = this.records.get(id);
    if (!entry) return false;
    const { status } = entry.phone;
    if (status !== 'reserved' && status !== 'sold' && status !== 'available') {
      return false;
    }
    entry.phone = {
      ...entry.phone,
      status: 'available',
      stockQty: entry.phone.stockQty + qty,
      updatedAt: new Date().toISOString(),
    };
    return true;
  }
}

export const catalogStore = new CatalogStore();
