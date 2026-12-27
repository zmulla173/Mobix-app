import { auth } from '../lib/firebase.ts';
import type { DemoListingSeedItem } from '../data/demoCatalogSeed.ts';

export interface DemoSellerProfile {
  id: string;
  sellerName: string;
  phoneNumber: string | null;
  email: string | null;
  location: string;
  sellerType: 'individual' | 'business';
  isDemo: true;
  createdAt: string;
  updatedAt: string;
}

export interface DemoSellerListing extends DemoListingSeedItem {
  demoSellerId: string;
  isDemo: true;
  mediaUrls?: string[];
  updatedAt: string;
}

export interface DemoModeStatus {
  demoModeEnabled: boolean;
  demoModeEnvEnabled: boolean;
  listingCount: number;
  activeListingCount: number;
  sellerCount: number;
  updatedAt: string;
}

interface StoredDemoSession {
  sellerId: string;
  ownerToken: string;
}

const SESSION_STORAGE_KEY = 'mobix_demo_seller_session_v1';

export function loadStoredDemoSession(): StoredDemoSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDemoSession>;
    if (typeof parsed.sellerId === 'string' && typeof parsed.ownerToken === 'string') {
      return { sellerId: parsed.sellerId, ownerToken: parsed.ownerToken };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredDemoSession(session: StoredDemoSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

async function parseErrorMessage(resp: Response, fallback: string): Promise<string> {
  try {
    const payload = (await resp.json()) as { message?: string };
    return payload.message || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchDemoStatus(): Promise<DemoModeStatus> {
  const resp = await fetch('/api/v1/demo/status');
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, 'Unable to load demo mode status.'));
  }
  return (await resp.json()) as DemoModeStatus;
}

export async function fetchDemoListings(opts?: {
  demoSellerId?: string;
  ownerToken?: string;
}): Promise<{ demoModeEnabled: boolean; items: DemoSellerListing[] }> {
  const qs = opts?.demoSellerId ? `?demoSellerId=${encodeURIComponent(opts.demoSellerId)}` : '';
  const headers: Record<string, string> = {};
  if (opts?.ownerToken) headers['x-demo-seller-token'] = opts.ownerToken;
  const resp = await fetch(`/api/v1/demo/listings${qs}`, { headers });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, 'Unable to load demo listings.'));
  }
  return (await resp.json()) as { demoModeEnabled: boolean; items: DemoSellerListing[] };
}

export async function fetchMyDemoSellerProfile(
  sellerId: string,
  ownerToken: string
): Promise<DemoSellerProfile | null> {
  const resp = await fetch(`/api/v1/demo/sellers/${encodeURIComponent(sellerId)}`, {
    headers: { 'x-demo-seller-token': ownerToken },
  });
  if (resp.status === 404) return null;
  if (!resp.ok) return null;
  const data = (await resp.json()) as { seller: DemoSellerProfile; isOwner: boolean };
  return data.isOwner ? data.seller : null;
}

export async function createDemoSellerProfile(input: {
  sellerName: string;
  phoneNumber?: string;
  email?: string;
  location: string;
  sellerType: 'individual' | 'business';
}): Promise<{ seller: DemoSellerProfile; ownerToken: string }> {
  const resp = await fetch('/api/v1/demo/sellers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, 'Unable to create demo seller profile.'));
  }
  const data = (await resp.json()) as { seller: DemoSellerProfile; ownerToken: string };
  saveStoredDemoSession({ sellerId: data.seller.id, ownerToken: data.ownerToken });
  return data;
}

export async function updateDemoSellerProfile(
  sellerId: string,
  ownerToken: string,
  patch: {
    sellerName?: string;
    phoneNumber?: string;
    email?: string;
    location?: string;
    sellerType?: 'individual' | 'business';
  }
): Promise<DemoSellerProfile> {
  const resp = await fetch(`/api/v1/demo/sellers/${encodeURIComponent(sellerId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-demo-seller-token': ownerToken,
    },
    body: JSON.stringify(patch),
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, 'Unable to update demo seller profile.'));
  }
  const data = (await resp.json()) as { seller: DemoSellerProfile };
  return data.seller;
}

export async function uploadDemoProductImage(file: File): Promise<{
  url: string;
  mimeType: string;
  sizeBytes: number;
}> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });

  const resp = await fetch('/api/v1/demo/uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl, fileName: file.name }),
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, 'Image upload failed.'));
  }
  return (await resp.json()) as { url: string; mimeType: string; sizeBytes: number };
}

export async function createDemoListingApi(
  ownerToken: string,
  payload: Record<string, unknown>
): Promise<DemoSellerListing> {
  const resp = await fetch('/api/v1/demo/listings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-demo-seller-token': ownerToken,
    },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, 'Unable to add demo listing.'));
  }
  const data = (await resp.json()) as { listing: DemoSellerListing };
  return data.listing;
}

export async function updateDemoListingApi(
  id: string,
  ownerToken: string,
  payload: Record<string, unknown>
): Promise<DemoSellerListing> {
  const resp = await fetch(`/api/v1/demo/listings/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-demo-seller-token': ownerToken,
    },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, 'Unable to update demo listing.'));
  }
  const data = (await resp.json()) as { listing: DemoSellerListing };
  return data.listing;
}

export async function deleteDemoListingApi(id: string, ownerToken: string): Promise<void> {
  const resp = await fetch(`/api/v1/demo/listings/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'x-demo-seller-token': ownerToken },
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, 'Unable to delete demo listing.'));
  }
}

/* ---------------- Admin Demo Backend Management ---------------- */

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Admin sign-in is required for this action.');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchAdminDemoOverview(): Promise<{
  demoModeEnabled: boolean;
  sellers: DemoSellerProfile[];
  listings: DemoSellerListing[];
}> {
  const headers = await getAdminAuthHeaders();
  const resp = await fetch('/api/v1/demo/admin/overview', { headers });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, 'Unable to load admin demo overview.'));
  }
  return (await resp.json()) as {
    demoModeEnabled: boolean;
    sellers: DemoSellerProfile[];
    listings: DemoSellerListing[];
  };
}

export async function setAdminDemoMode(demoModeEnabled: boolean): Promise<{ demoModeEnabled: boolean }> {
  const headers = await getAdminAuthHeaders();
  const resp = await fetch('/api/v1/demo/admin/settings', {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ demoModeEnabled }),
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, 'Unable to update server DEMO_MODE setting.'));
  }
  return (await resp.json()) as { demoModeEnabled: boolean };
}

export async function resetAdminDemoStore(): Promise<{
  listingCount: number;
  deletedSellers: number;
  deletedUploads: number;
}> {
  const headers = await getAdminAuthHeaders();
  const resp = await fetch('/api/v1/demo/admin/reset', {
    method: 'POST',
    headers,
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, 'Unable to reset demo database.'));
  }
  return (await resp.json()) as {
    listingCount: number;
    deletedSellers: number;
    deletedUploads: number;
  };
}

export async function deleteAdminDemoSeller(id: string): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const resp = await fetch(`/api/v1/demo/admin/sellers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, 'Unable to delete demo seller.'));
  }
}

export async function deleteAdminDemoListing(id: string): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const resp = await fetch(`/api/v1/demo/admin/listings/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp, 'Unable to delete demo listing.'));
  }
}
