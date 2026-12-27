import { useCallback, useEffect, useState } from 'react';

export const MAX_COMPARE_ITEMS = 4;
export const MAX_RECENTLY_VIEWED = 6;

const WISHLIST_KEY = 'mobix_wishlist_v1';
const COMPARE_KEY = 'mobix_compare_v1';
const RECENT_KEY = 'mobix_recent_v1';
const CART_PREVIEW_KEY = 'mobix_cart_preview_v1';

export function toggleIdInList(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
}

export function toggleCompareId(
  list: readonly string[],
  id: string,
  maxItems = MAX_COMPARE_ITEMS
): { next: string[]; limitReached: boolean } {
  if (list.includes(id)) {
    return { next: list.filter((item) => item !== id), limitReached: false };
  }
  if (list.length >= maxItems) {
    return { next: [...list], limitReached: true };
  }
  return { next: [...list, id], limitReached: false };
}

export function addRecentlyViewedId(
  list: readonly string[],
  id: string,
  maxItems = MAX_RECENTLY_VIEWED
): string[] {
  return [id, ...list.filter((item) => item !== id)].slice(0, maxItems);
}

function readStringArray(key: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeStringArray(key: string, values: string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(values));
  } catch {
    // Ignore storage quota or restricted context errors.
  }
}

export function useMarketplaceState() {
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => readStringArray(WISHLIST_KEY));
  const [compareIds, setCompareIds] = useState<string[]>(() => readStringArray(COMPARE_KEY));
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() =>
    readStringArray(RECENT_KEY)
  );
  const [cartPreviewIds, setCartPreviewIds] = useState<string[]>(() =>
    readStringArray(CART_PREVIEW_KEY)
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    writeStringArray(WISHLIST_KEY, wishlistIds);
  }, [wishlistIds]);

  useEffect(() => {
    writeStringArray(COMPARE_KEY, compareIds);
  }, [compareIds]);

  useEffect(() => {
    writeStringArray(RECENT_KEY, recentlyViewedIds);
  }, [recentlyViewedIds]);

  useEffect(() => {
    writeStringArray(CART_PREVIEW_KEY, cartPreviewIds);
  }, [cartPreviewIds]);

  const showFeedback = useCallback((message: string) => {
    setFeedback(message);
  }, []);

  const clearFeedback = useCallback(() => {
    setFeedback(null);
  }, []);

  const toggleWishlist = useCallback((phoneId: string, title?: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(phoneId);
      const next = toggleIdInList(prev, phoneId);
      setFeedback(
        exists
          ? `Removed ${title ?? 'phone'} from wishlist.`
          : `Saved ${title ?? 'phone'} to wishlist.`
      );
      return next;
    });
  }, []);

  const toggleCompare = useCallback((phoneId: string, title?: string) => {
    setCompareIds((prev) => {
      const { next, limitReached } = toggleCompareId(prev, phoneId);
      if (limitReached) {
        setFeedback(`Compare supports up to ${MAX_COMPARE_ITEMS} phones. Remove one first.`);
      } else if (prev.includes(phoneId)) {
        setFeedback(`Removed ${title ?? 'phone'} from compare.`);
      } else {
        setFeedback(`Added ${title ?? 'phone'} to compare (${next.length}/${MAX_COMPARE_ITEMS}).`);
      }
      return next;
    });
  }, []);

  const recordView = useCallback((phoneId: string) => {
    setRecentlyViewedIds((prev) => addRecentlyViewedId(prev, phoneId));
  }, []);

  const addToCartPreview = useCallback((phoneId: string, title?: string) => {
    setCartPreviewIds((prev) => {
      if (prev.includes(phoneId)) {
        setFeedback(`${title ?? 'Phone'} is already in your cart preview.`);
        return prev;
      }
      setFeedback(`Added ${title ?? 'phone'} to cart preview (full checkout in Stage 4).`);
      return [...prev, phoneId];
    });
  }, []);

  return {
    wishlistIds,
    compareIds,
    recentlyViewedIds,
    cartPreviewIds,
    feedback,
    showFeedback,
    clearFeedback,
    toggleWishlist,
    toggleCompare,
    recordView,
    addToCartPreview,
  };
}
