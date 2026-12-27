import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { FIRESTORE_MAX_LENGTHS, isValidFirestoreId } from '../config/firebaseSchema.ts';
import { MOCK_PHONES } from '../data/mockCatalog.ts';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type { PaginatedResult, PhoneListing } from '../types/domain.ts';
import type { PhoneQueryFilters, PhoneRepository } from '../types/repositories.ts';
import { mapDocToPhoneListing, sanitizePhonePayload } from './firestorePayload.ts';
import { buildSearchSuggestions, filterAndSortPhones } from './mockPhoneRepository.ts';

const PHONES_COLLECTION = 'phones';
const DEFAULT_QUERY_LIMIT = 50;

/**
 * Firestore implementation of PhoneRepository.
 * Uses bounded one-time reads (limit <= 50) for quota efficiency.
 */
export class FirestorePhoneRepository implements PhoneRepository {
  async list(filters: PhoneQueryFilters): Promise<PaginatedResult<PhoneListing>> {
    try {
      const constraints = [where('status', '==', 'available'), limit(DEFAULT_QUERY_LIMIT)];
      const q = query(collection(db, PHONES_COLLECTION), ...constraints);
      const snapshot = await getDocs(q);
      const rows = snapshot.docs.map((snap) =>
        mapDocToPhoneListing(snap.data() as Record<string, unknown>)
      );
      const filtered = filterAndSortPhones(rows, filters);
      const page = Math.max(1, filters.page ?? 1);
      const pageSize = Math.max(1, Math.min(DEFAULT_QUERY_LIMIT, filters.pageSize ?? 12));
      const start = (page - 1) * pageSize;

      return {
        items: filtered.slice(start, start + pageSize),
        total: filtered.length,
        page,
        pageSize,
        isMockData: filtered.length > 0 && filtered.every((item) => item.isMockData),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, PHONES_COLLECTION);
    }
  }

  async getById(id: string): Promise<PhoneListing | null> {
    if (!isValidFirestoreId(id)) return null;
    const path = `${PHONES_COLLECTION}/${id}`;
    try {
      const snap = await getDoc(doc(db, PHONES_COLLECTION, id));
      if (!snap.exists()) return null;
      return mapDocToPhoneListing(snap.data() as Record<string, unknown>);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  async getBySlug(slug: string): Promise<PhoneListing | null> {
    try {
      const q = query(
        collection(db, PHONES_COLLECTION),
        where('status', '==', 'available'),
        where('slug', '==', slug),
        limit(1)
      );
      const snapshot = await getDocs(q);
      if (snapshot.empty) return null;
      return mapDocToPhoneListing(snapshot.docs[0].data() as Record<string, unknown>);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, PHONES_COLLECTION);
    }
  }

  async getSuggestions(searchQuery: string): Promise<string[]> {
    const result = await this.list({ q: searchQuery, page: 1, pageSize: 20 });
    return buildSearchSuggestions(result.items, searchQuery);
  }

  async save(listing: PhoneListing): Promise<PhoneListing> {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      throw new Error('Sign in with Google before saving listings to Firestore.');
    }
    const payload = sanitizePhonePayload(listing, uid);
    const path = `${PHONES_COLLECTION}/${payload.id}`;
    try {
      await setDoc(doc(db, PHONES_COLLECTION, payload.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        ...listing,
        id: payload.id,
        slug: payload.slug,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  /**
   * Explicit user-triggered seed for up to 8 labelled demo phones.
   * Never call on mount or inside an empty snapshot listener.
   */
  async seedSampleCatalogOnce(isAdminUser: boolean): Promise<number> {
    const uid = auth.currentUser?.uid;
    if (!uid || !isAdminUser) {
      throw new Error('Admin Google sign-in is required to seed the sample catalog.');
    }

    try {
      const existingCheck = await getDocs(
        query(collection(db, PHONES_COLLECTION), where('status', '==', 'available'), limit(1))
      );
      if (!existingCheck.empty) {
        return 0;
      }

      const batch = writeBatch(db);
      const seedItems = MOCK_PHONES.slice(0, 8);
      for (const phone of seedItems) {
        const payload = sanitizePhonePayload({ ...phone, isMockData: true }, uid);
        const ref = doc(db, PHONES_COLLECTION, payload.id);
        batch.set(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return seedItems.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, PHONES_COLLECTION);
    }
  }
}

export async function syncWishlistItemToFirestore(
  userId: string,
  phoneId: string,
  save: boolean
): Promise<void> {
  if (!isValidFirestoreId(userId) || !isValidFirestoreId(phoneId)) return;
  const path = `users/${userId}/wishlist/${phoneId}`;
  try {
    const ref = doc(db, 'users', userId, 'wishlist', phoneId);
    if (save) {
      await setDoc(ref, {
        phoneId,
        userId,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, save ? OperationType.WRITE : OperationType.DELETE, path);
  }
}

export async function syncCartItemToFirestore(
  userId: string,
  phoneId: string,
  quantity: number
): Promise<void> {
  if (!isValidFirestoreId(userId) || !isValidFirestoreId(phoneId)) return;
  const clamped = Math.max(0, Math.min(FIRESTORE_MAX_LENGTHS.maxCartQuantity, Math.round(quantity)));
  const path = `users/${userId}/cart/${phoneId}`;
  try {
    const ref = doc(db, 'users', userId, 'cart', phoneId);
    if (clamped === 0) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        phoneId,
        userId,
        quantity: clamped,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, clamped === 0 ? OperationType.DELETE : OperationType.WRITE, path);
  }
}

export const firestorePhoneRepository = new FirestorePhoneRepository();
