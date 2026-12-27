import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DEMO_CATALOG_SEED, type DemoListingSeedItem } from '../../../src/data/demoCatalogSeed.ts';

export interface DemoSellerRecord {
  id: string;
  ownerTokenHash: string;
  sellerName: string;
  phoneNumber: string | null;
  email: string | null;
  location: string;
  sellerType: 'individual' | 'business';
  isDemo: true;
  createdAt: string;
  updatedAt: string;
}

export interface DemoSellerPublicProfile {
  id: string;
  sellerName: string;
  location: string;
  sellerType: 'individual' | 'business';
  isDemo: true;
  createdAt: string;
  updatedAt: string;
}

export interface DemoSellerOwnerProfile extends DemoSellerPublicProfile {
  phoneNumber: string | null;
  email: string | null;
}

export interface DemoMarketplaceListing extends DemoListingSeedItem {
  demoSellerId: string;
  isDemo: true;
  mediaUrls?: string[];
  updatedAt: string;
}

interface DemoStoreState {
  demoModeEnabled: boolean;
  sellers: DemoSellerRecord[];
  listings: DemoMarketplaceListing[];
  updatedAt: string;
}

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), '.data');
const ALLOWED_UPLOAD_EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const DEMO_UPLOAD_FILE_REGEX = /^dimg_[0-9]+_[a-f0-9]{12}\.(jpg|png|webp)$/;
export const MAX_DEMO_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_DEMO_UPLOAD_FILES = 60;
export const MAX_DEMO_UPLOAD_TOTAL_BYTES = 100 * 1024 * 1024;
export const MAX_DEMO_SELLERS = 50;
export const MAX_DEMO_LISTINGS = 100;
export const DEMO_SEED_OWNER_ID = 'demo_seed';

function isDemoEnvEnabled(): boolean {
  return process.env.NODE_ENV === 'production'
    ? process.env.DEMO_MODE === 'true'
    : process.env.DEMO_MODE !== 'false';
}

function getStorePath(): string {
  const custom = process.env.DEMO_STORE_FILE;
  if (custom) return path.resolve(custom);
  return path.join(DEFAULT_DATA_DIR, 'demo-store.json');
}

export function getUploadsDir(): string {
  const custom = process.env.DEMO_UPLOADS_DIR;
  if (custom) return path.resolve(custom);
  return path.join(DEFAULT_DATA_DIR, 'demo-uploads');
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function constantTimeTokenMatches(rawToken: string, expectedHash: string): boolean {
  if (!rawToken || !expectedHash) return false;
  const candidate = Buffer.from(hashToken(rawToken), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function buildSeedListings(): DemoMarketplaceListing[] {
  return DEMO_CATALOG_SEED.map((item) => ({
    ...item,
    demoSellerId: DEMO_SEED_OWNER_ID,
    isDemo: true,
    mediaUrls: item.imageUrl ? [item.imageUrl] : [],
    updatedAt: item.createdAt,
  }));
}

function createInitialState(): DemoStoreState {
  return {
    demoModeEnabled: isDemoEnvEnabled(),
    sellers: [],
    listings: buildSeedListings(),
    updatedAt: new Date().toISOString(),
  };
}

function ensureParentDir(filePath: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function persistState(state: DemoStoreState): void {
  const filePath = getStorePath();
  ensureParentDir(filePath);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function loadState(): DemoStoreState {
  const filePath = getStorePath();
  if (!fs.existsSync(filePath)) {
    const initial = createInitialState();
    persistState(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DemoStoreState>;
    return {
      demoModeEnabled:
        typeof parsed.demoModeEnabled === 'boolean'
          ? parsed.demoModeEnabled
          : isDemoEnvEnabled(),
      sellers: Array.isArray(parsed.sellers) ? parsed.sellers : [],
      listings: Array.isArray(parsed.listings) ? parsed.listings : buildSeedListings(),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    const recovered = createInitialState();
    persistState(recovered);
    return recovered;
  }
}

export function toPublicSeller(record: DemoSellerRecord): DemoSellerPublicProfile {
  return {
    id: record.id,
    sellerName: record.sellerName,
    location: record.location,
    sellerType: record.sellerType,
    isDemo: true,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function toOwnerSeller(record: DemoSellerRecord): DemoSellerOwnerProfile {
  return {
    ...toPublicSeller(record),
    phoneNumber: record.phoneNumber,
    email: record.email,
  };
}

function detectImageMimeFromMagicBytes(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export const demoStore = {
  getStatus() {
    const state = loadState();
    const activeListings = state.listings.filter((item) => item.isActive).length;
    const envEnabled = isDemoEnvEnabled();
    return {
      demoModeEnabled: envEnabled && state.demoModeEnabled,
      demoModeEnvEnabled: envEnabled,
      listingCount: state.listings.length,
      activeListingCount: activeListings,
      sellerCount: state.sellers.length,
      updatedAt: state.updatedAt,
    };
  },

  isDemoModeEnabled(): boolean {
    if (!isDemoEnvEnabled()) return false;
    return loadState().demoModeEnabled;
  },

  setDemoModeEnabled(enabled: boolean): DemoStoreState {
    const state = loadState();
    state.demoModeEnabled = Boolean(enabled);
    state.updatedAt = new Date().toISOString();
    persistState(state);
    return state;
  },

  listListings(opts: { includeInactive?: boolean; demoSellerId?: string } = {}): DemoMarketplaceListing[] {
    const state = loadState();
    return state.listings
      .filter((item) => {
        if (opts.demoSellerId && item.demoSellerId !== opts.demoSellerId) return false;
        if (!opts.includeInactive && !item.isActive) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  listSellersForAdmin(): DemoSellerOwnerProfile[] {
    return loadState()
      .sellers.map(toOwnerSeller)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  getSellerById(id: string): DemoSellerRecord | null {
    return loadState().sellers.find((s) => s.id === id) ?? null;
  },

  createSeller(input: {
    sellerName: string;
    phoneNumber: string | null;
    email: string | null;
    location: string;
    sellerType: 'individual' | 'business';
  }): { seller: DemoSellerOwnerProfile; ownerToken: string } {
    const state = loadState();
    if (state.sellers.length >= MAX_DEMO_SELLERS) {
      throw new Error('Demo seller limit reached. Reset demo data or remove older demo sellers.');
    }
    const now = new Date().toISOString();
    const id = `dseller_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const ownerToken = `dtok_${crypto.randomBytes(24).toString('hex')}`;
    const record: DemoSellerRecord = {
      id,
      ownerTokenHash: hashToken(ownerToken),
      sellerName: input.sellerName,
      phoneNumber: input.phoneNumber,
      email: input.email,
      location: input.location,
      sellerType: input.sellerType,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    };
    state.sellers.unshift(record);
    state.updatedAt = now;
    persistState(state);
    return { seller: toOwnerSeller(record), ownerToken };
  },

  updateSeller(
    id: string,
    patch: Partial<Pick<DemoSellerRecord, 'sellerName' | 'phoneNumber' | 'email' | 'location' | 'sellerType'>>
  ): DemoSellerOwnerProfile | null {
    const state = loadState();
    const idx = state.sellers.findIndex((s) => s.id === id);
    if (idx < 0) return null;
    const now = new Date().toISOString();
    const updated: DemoSellerRecord = {
      ...state.sellers[idx],
      ...patch,
      updatedAt: now,
    };
    state.sellers[idx] = updated;
    // Sync display name & location onto listings belonging to this demo seller.
    state.listings = state.listings.map((item) =>
      item.demoSellerId === id
        ? {
            ...item,
            sellerName: updated.sellerName.startsWith('DEMO')
              ? updated.sellerName
              : `${updated.sellerName} (DEMO)`,
            sellerLocation: updated.location,
            sellerType: updated.sellerType,
            updatedAt: now,
          }
        : item
    );
    state.updatedAt = now;
    persistState(state);
    return toOwnerSeller(updated);
  },

  getListingById(id: string): DemoMarketplaceListing | null {
    return loadState().listings.find((item) => item.id === id) ?? null;
  },

  createListing(item: DemoMarketplaceListing): DemoMarketplaceListing {
    const state = loadState();
    if (state.listings.length >= MAX_DEMO_LISTINGS) {
      throw new Error('Demo listing limit reached. Reset demo data or remove older demo listings.');
    }
    state.listings.unshift(item);
    state.updatedAt = new Date().toISOString();
    persistState(state);
    return item;
  },

  updateListing(
    id: string,
    updater: (existing: DemoMarketplaceListing) => DemoMarketplaceListing
  ): DemoMarketplaceListing | null {
    const state = loadState();
    const idx = state.listings.findIndex((item) => item.id === id);
    if (idx < 0) return null;
    const next = updater(state.listings[idx]);
    next.id = state.listings[idx].id;
    next.demoSellerId = state.listings[idx].demoSellerId;
    next.isDemo = true;
    next.updatedAt = new Date().toISOString();
    state.listings[idx] = next;
    state.updatedAt = next.updatedAt;
    persistState(state);
    return next;
  },

  deleteListing(id: string): boolean {
    const state = loadState();
    const before = state.listings.length;
    state.listings = state.listings.filter((item) => item.id !== id);
    if (state.listings.length === before) return false;
    state.updatedAt = new Date().toISOString();
    persistState(state);
    return true;
  },

  deleteSellerAndListings(sellerId: string): { deletedSeller: boolean; deletedListings: number } {
    const state = loadState();
    const sellerBefore = state.sellers.length;
    const listingsBefore = state.listings.length;
    state.sellers = state.sellers.filter((s) => s.id !== sellerId);
    state.listings = state.listings.filter((l) => l.demoSellerId !== sellerId);
    const deletedSeller = state.sellers.length < sellerBefore;
    const deletedListings = listingsBefore - state.listings.length;
    if (deletedSeller || deletedListings > 0) {
      state.updatedAt = new Date().toISOString();
      persistState(state);
    }
    return { deletedSeller, deletedListings };
  },

  saveUploadedImage(dataUrl: string): { fileName: string; url: string; mimeType: string; sizeBytes: number } {
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
    if (!match) {
      throw new Error('Only JPG, PNG, and WebP image uploads are supported.');
    }
    const declaredMime = match[1];
    const base64Body = match[2].replace(/\s+/g, '');
    const buf = Buffer.from(base64Body, 'base64');
    if (buf.length === 0 || buf.length > MAX_DEMO_UPLOAD_BYTES) {
      throw new Error('Image file must be non-empty and under 5 MB.');
    }
    const sniffedMime = detectImageMimeFromMagicBytes(buf);
    if (!sniffedMime || sniffedMime !== declaredMime) {
      throw new Error('Uploaded file content does not match a valid JPG, PNG, or WebP image.');
    }
    const ext = ALLOWED_UPLOAD_EXT_BY_MIME[sniffedMime];
    const uploadsDir = getUploadsDir();
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const existingFiles = fs
      .readdirSync(uploadsDir)
      .filter((entry) => DEMO_UPLOAD_FILE_REGEX.test(entry))
      .map((entry) => {
        const fullPath = path.join(uploadsDir, entry);
        const stat = fs.statSync(fullPath);
        return { entry, fullPath, size: stat.size, mtimeMs: stat.mtimeMs };
      })
      .sort((a, b) => a.mtimeMs - b.mtimeMs);

    let totalBytes = existingFiles.reduce((sum, f) => sum + f.size, 0);
    while (
      existingFiles.length >= MAX_DEMO_UPLOAD_FILES ||
      (existingFiles.length > 0 && totalBytes + buf.length > MAX_DEMO_UPLOAD_TOTAL_BYTES)
    ) {
      const oldest = existingFiles.shift();
      if (!oldest) break;
      try {
        fs.unlinkSync(oldest.fullPath);
        totalBytes = Math.max(0, totalBytes - oldest.size);
      } catch {
        // Ignore concurrent unlink
      }
    }

    const fileName = `dimg_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(uploadsDir, fileName), buf);
    return {
      fileName,
      url: `/api/v1/demo/uploads/${fileName}`,
      mimeType: sniffedMime,
      sizeBytes: buf.length,
    };
  },

  resetAllDemoData(): { listingCount: number; deletedSellers: number; deletedUploads: number } {
    const prev = loadState();
    const deletedSellers = prev.sellers.length;
    const uploadsDir = getUploadsDir();
    let deletedUploads = 0;
    if (fs.existsSync(uploadsDir)) {
      for (const entry of fs.readdirSync(uploadsDir)) {
        if (DEMO_UPLOAD_FILE_REGEX.test(entry)) {
          fs.unlinkSync(path.join(uploadsDir, entry));
          deletedUploads += 1;
        }
      }
    }
    const next: DemoStoreState = {
      demoModeEnabled: prev.demoModeEnabled,
      sellers: [],
      listings: buildSeedListings(),
      updatedAt: new Date().toISOString(),
    };
    persistState(next);
    return {
      listingCount: next.listings.length,
      deletedSellers,
      deletedUploads,
    };
  },
};
