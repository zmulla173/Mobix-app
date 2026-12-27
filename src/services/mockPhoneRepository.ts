import { MOCK_PHONES } from '../data/mockCatalog.ts';
import type { PaginatedResult, PhoneListing } from '../types/domain.ts';
import type { PhoneQueryFilters, PhoneRepository } from '../types/repositories.ts';

/**
 * Pure filtering, sorting, and suggestion helpers.
 * Reused by Stage 3 mock repository and unit tests.
 */
export function filterAndSortPhones(
  source: readonly PhoneListing[],
  filters: PhoneQueryFilters
): PhoneListing[] {
  const q = filters.q?.trim().toLowerCase() ?? '';
  const brand = filters.brand?.trim().toLowerCase() ?? '';

  const filtered = source.filter((phone) => {
    if (brand && phone.brand.toLowerCase() !== brand) return false;
    if (filters.listingType && phone.listingType !== filters.listingType) return false;
    if (filters.condition && phone.conditionGrade !== filters.condition) return false;
    if (filters.ramGb !== undefined && phone.ramGb !== filters.ramGb) return false;
    if (filters.storageGb !== undefined && phone.storageGb !== filters.storageGb) return false;
    if (filters.minPriceMinor !== undefined && phone.price.amountMinor < filters.minPriceMinor) {
      return false;
    }
    if (filters.maxPriceMinor !== undefined && phone.price.amountMinor > filters.maxPriceMinor) {
      return false;
    }
    if (q) {
      const haystack = [
        phone.brand,
        phone.model,
        phone.title,
        phone.color,
        phone.listingType,
        phone.conditionGrade,
        `${phone.ramGb}gb`,
        `${phone.storageGb}gb`,
        ...Object.values(phone.specs),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  if (filters.sort === 'price_asc') {
    sorted.sort((a, b) => a.price.amountMinor - b.price.amountMinor);
  } else if (filters.sort === 'price_desc') {
    sorted.sort((a, b) => b.price.amountMinor - a.price.amountMinor);
  } else {
    sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  return sorted;
}

export function buildSearchSuggestions(
  source: readonly PhoneListing[],
  query: string,
  limit = 6
): string[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];

  const matches = new Set<string>();
  for (const phone of source) {
    if (phone.brand.toLowerCase().includes(normalized)) {
      matches.add(phone.brand);
    }
    if (`${phone.brand} ${phone.model}`.toLowerCase().includes(normalized)) {
      matches.add(`${phone.brand} ${phone.model}`);
    }
    if (phone.title.toLowerCase().includes(normalized)) {
      matches.add(phone.title);
    }
    if (matches.size >= limit) break;
  }

  return Array.from(matches).slice(0, limit);
}

/**
 * In-memory mock implementation of PhoneRepository for Stages 3-12.
 * Stage 13 swaps this cleanly for the PostgreSQL adapter.
 */
export class MockPhoneRepository implements PhoneRepository {
  private readonly items: PhoneListing[];

  constructor(initialItems: readonly PhoneListing[] = MOCK_PHONES) {
    this.items = initialItems.map((item) => ({ ...item, isMockData: true }));
  }

  async list(filters: PhoneQueryFilters): Promise<PaginatedResult<PhoneListing>> {
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.max(1, filters.pageSize ?? 12);
    const all = filterAndSortPhones(this.items, filters);
    const start = (page - 1) * pageSize;

    return {
      items: all.slice(start, start + pageSize),
      total: all.length,
      page,
      pageSize,
      isMockData: true,
    };
  }

  async getById(id: string): Promise<PhoneListing | null> {
    return this.items.find((item) => item.id === id) ?? null;
  }

  async getBySlug(slug: string): Promise<PhoneListing | null> {
    return this.items.find((item) => item.slug === slug) ?? null;
  }

  async getSuggestions(query: string): Promise<string[]> {
    return buildSearchSuggestions(this.items, query);
  }

  async save(listing: PhoneListing): Promise<PhoneListing> {
    const index = this.items.findIndex((item) => item.id === listing.id);
    if (index >= 0) {
      this.items[index] = listing;
    } else {
      this.items.push(listing);
    }
    return listing;
  }
}

export const mockPhoneRepository = new MockPhoneRepository();
