import { LayoutGrid, List, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BatteryReadout } from '../../components/phones/BatteryReadout.tsx';
import { PhoneCard } from '../../components/phones/PhoneCard.tsx';
import { PhoneImage } from '../../components/phones/PhoneImage.tsx';
import {
  Button,
  EmptyState,
  ErrorState,
  Notice,
  SectionHeader,
  Skeleton,
} from '../../components/ui/index.ts';
import { formatMoney } from '../../config/regions.ts';
import { MARKETPLACE_BRANDS } from '../../data/demoCatalogSeed.ts';
import { CONDITION_LABELS } from '../../data/mockCatalog.ts';
import { filterAndSortPhones } from '../../services/mockPhoneRepository.ts';
import type { ConditionGrade, ListingType, PhoneListing } from '../../types/domain.ts';

interface BrowsePageProps {
  phones: readonly PhoneListing[];
  initialQuery?: string;
  initialBrand?: string;
  initialListingType?: ListingType;
  initialMaxPriceInr?: number;
  wishlistIds: readonly string[];
  compareIds: readonly string[];
  onOpenDetails: (phone: PhoneListing) => void;
  onQuickView: (phone: PhoneListing) => void;
  onToggleWishlist: (phone: PhoneListing) => void;
  onToggleCompare: (phone: PhoneListing) => void;
  onAddToCart?: (phone: PhoneListing) => void;
}

type SortOption = 'newest' | 'price_asc' | 'price_desc';

const LISTING_TYPES: ReadonlyArray<{ value: ListingType; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'refurbished', label: 'Refurbished' },
  { value: 'used', label: 'Used' },
];

const CONDITIONS: readonly ConditionGrade[] = ['mint', 'excellent', 'good', 'fair'];
const RAM_OPTIONS = [8, 12, 16] as const;
const STORAGE_OPTIONS = [128, 256, 512] as const;
const BATTERY_CAPS = [85, 90, 95] as const;

export function BrowsePage({
  phones,
  initialQuery = '',
  initialBrand = '',
  initialListingType,
  initialMaxPriceInr,
  wishlistIds,
  compareIds,
  onOpenDetails,
  onQuickView,
  onToggleWishlist,
  onToggleCompare,
  onAddToCart,
}: BrowsePageProps) {
  const [query, setQuery] = useState(initialQuery);
  const [brand, setBrand] = useState(initialBrand);
  const [listingType, setListingType] = useState<ListingType | undefined>(initialListingType);
  const [condition, setCondition] = useState<ConditionGrade | undefined>(undefined);
  const [ramGb, setRamGb] = useState<number | undefined>(undefined);
  const [storageGb, setStorageGb] = useState<number | undefined>(undefined);
  const [locationQuery, setLocationQuery] = useState('');
  const [maxPriceInr, setMaxPriceInr] = useState<number | undefined>(initialMaxPriceInr);
  const [minBatteryPct, setMinBatteryPct] = useState<number | undefined>(undefined);
  const [sort, setSort] = useState<SortOption>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [simulatedError, setSimulatedError] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setBrand(initialBrand);
  }, [initialBrand]);

  useEffect(() => {
    setListingType(initialListingType);
  }, [initialListingType]);

  useEffect(() => {
    setMaxPriceInr(initialMaxPriceInr);
  }, [initialMaxPriceInr]);

  const results = useMemo(() => {
    const base = filterAndSortPhones(phones, {
      q: query,
      brand: brand || undefined,
      listingType,
      condition,
      ramGb,
      storageGb,
      maxPriceMinor: maxPriceInr !== undefined ? maxPriceInr * 100 : undefined,
      sort,
    });
    const loc = locationQuery.trim().toLowerCase();
    return base.filter((phone) => {
      if (minBatteryPct !== undefined && (phone.battery.healthPct === null || phone.battery.healthPct < minBatteryPct)) {
        return false;
      }
      if (loc && !(phone.location ?? '').toLowerCase().includes(loc)) {
        return false;
      }
      return true;
    });
  }, [phones, query, brand, listingType, condition, ramGb, storageGb, locationQuery, maxPriceInr, minBatteryPct, sort]);

  const activeChips: Array<{ label: string; onRemove: () => void }> = [];
  if (query.trim()) activeChips.push({ label: `Search: ${query}`, onRemove: () => setQuery('') });
  if (brand) activeChips.push({ label: brand, onRemove: () => setBrand('') });
  if (listingType) {
    activeChips.push({
      label: listingType[0].toUpperCase() + listingType.slice(1),
      onRemove: () => setListingType(undefined),
    });
  }
  if (condition) {
    activeChips.push({
      label: CONDITION_LABELS[condition],
      onRemove: () => setCondition(undefined),
    });
  }
  if (ramGb) {
    activeChips.push({ label: `${ramGb}GB RAM`, onRemove: () => setRamGb(undefined) });
  }
  if (storageGb) {
    activeChips.push({ label: `${storageGb}GB`, onRemove: () => setStorageGb(undefined) });
  }
  if (locationQuery.trim()) {
    activeChips.push({ label: `Location: ${locationQuery.trim()}`, onRemove: () => setLocationQuery('') });
  }
  if (maxPriceInr) {
    activeChips.push({
      label: `Under ₹${maxPriceInr.toLocaleString('en-IN')}`,
      onRemove: () => setMaxPriceInr(undefined),
    });
  }
  if (minBatteryPct) {
    activeChips.push({
      label: `Battery ${minBatteryPct}%+`,
      onRemove: () => setMinBatteryPct(undefined),
    });
  }

  const clearAll = () => {
    setQuery('');
    setBrand('');
    setListingType(undefined);
    setCondition(undefined);
    setRamGb(undefined);
    setStorageGb(undefined);
    setLocationQuery('');
    setMaxPriceInr(undefined);
    setMinBatteryPct(undefined);
    setSort('newest');
    setSimulatedError(false);
  };

  const triggerRetry = () => {
    setSimulatedError(false);
    setIsLoading(true);
    window.setTimeout(() => setIsLoading(false), 250);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        as="h1"
        title="Browse Phones"
        description={`${results.length} ${results.length === 1 ? 'listing' : 'listings'} matching your filters`}
      />

      {phones.some((p) => p.isDemo || p.isMockData) && (
        <Notice tone="info" title="DEMO listings active">
          Sample DEMO listings are separated from real seller listings and labelled DEMO. Admins can
          manage or disable DEMO_MODE in the Admin Control Center.
        </Notice>
      )}

      {/* Quick-Lens Filter Presets */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Quick filter presets">
        {[
          {
            label: 'All Phones',
            active: !listingType && !maxPriceInr && !minBatteryPct && !ramGb && !brand,
            apply: clearAll,
          },
          {
            label: 'Under ₹50k',
            active: maxPriceInr === 50000 && !listingType,
            apply: () => {
              clearAll();
              setMaxPriceInr(50000);
            },
          },
          {
            label: 'Refurbished Deals',
            active: listingType === 'refurbished' && !maxPriceInr,
            apply: () => {
              clearAll();
              setListingType('refurbished');
            },
          },
          {
            label: 'Battery 95%+',
            active: minBatteryPct === 95,
            apply: () => {
              clearAll();
              setMinBatteryPct(95);
            },
          },
          {
            label: '12GB+ Flagships',
            active: ramGb === 12,
            apply: () => {
              clearAll();
              setRamGb(12);
            },
          },
        ].map((preset) => (
          <button
            key={preset.label}
            type="button"
            aria-pressed={preset.active}
            onClick={preset.apply}
            className={`min-h-10 px-4 rounded-xl text-xs font-semibold border transition-all duration-150 cursor-pointer whitespace-nowrap backdrop-blur-md ${
              preset.active
                ? 'bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] border-transparent shadow-sm'
                : 'bg-white/55 dark:bg-[#0B1A24]/48 text-[#264251] dark:text-[#C5D8E3] border-[#0C1E28]/12 dark:border-white/14 hover:border-[#C97D00] dark:hover:border-[#F5B700]'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Search + Mobile Filter Trigger + Sort + Grid/List Toggle */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <label htmlFor="browse-search" className="sr-only">
            Search phones
          </label>
          <Search
            className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#456272] dark:text-[#8FB0C2] pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="browse-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search model, brand, processor, RAM, or storage... (⌘K)"
            className="w-full min-h-12 pl-11 pr-4 rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/65 dark:bg-[#0B1A24]/56 backdrop-blur-xl text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#5B7888] dark:placeholder:text-[#8FB0C2] hover:border-[#0C1E28]/28 dark:hover:border-white/30 focus:border-[#C97D00] dark:focus:border-[#F5B700] transition-colors duration-150 shadow-xs"
          />
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((open) => !open)}
            aria-expanded={mobileFiltersOpen}
            className="lg:hidden inline-flex items-center justify-center gap-2 min-h-12 px-4 rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/65 dark:bg-[#0B1A24]/56 backdrop-blur-xl text-xs font-semibold text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#C97D00] dark:hover:border-[#F5B700] transition-colors cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="h-4 w-4 text-[#C97D00] dark:text-[#F5B700]" aria-hidden="true" />
            <span>Filters{activeChips.length > 0 ? ` (${activeChips.length})` : ''}</span>
          </button>

          <label className="sr-only" htmlFor="browse-sort">
            Sort listings
          </label>
          <select
            id="browse-sort"
            value={sort}
            onChange={(event) => setSort(event.target.value as SortOption)}
            className="min-h-12 flex-1 md:w-48 rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/65 dark:bg-[#0B1A24]/56 backdrop-blur-xl px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#0C1E28]/28 dark:hover:border-white/30 focus:border-[#C97D00] dark:focus:border-[#F5B700] transition-colors duration-150 cursor-pointer shadow-xs"
          >
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Price: Low to high</option>
            <option value="price_desc">Price: High to low</option>
          </select>

          <div
            role="group"
            aria-label="View layout"
            className="inline-flex rounded-xl border border-[#0C1E28]/14 dark:border-white/16 overflow-hidden bg-white/65 dark:bg-[#0B1A24]/56 backdrop-blur-xl shrink-0 shadow-xs"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              aria-label="Grid view"
              className={`min-h-12 min-w-12 inline-flex items-center justify-center cursor-pointer transition-colors duration-150 ${
                viewMode === 'grid'
                  ? 'bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820]'
                  : 'text-[#456272] dark:text-[#A9C0CD] hover:bg-white/60 dark:hover:bg-white/10 hover:text-[#0C1E28] dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              aria-label="List view"
              className={`min-h-12 min-w-12 inline-flex items-center justify-center border-l border-[#0C1E28]/12 dark:border-white/14 cursor-pointer transition-colors duration-150 ${
                viewMode === 'list'
                  ? 'bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820]'
                  : 'text-[#456272] dark:text-[#A9C0CD] hover:bg-white/60 dark:hover:bg-white/10 hover:text-[#0C1E28] dark:hover:text-white'
              }`}
            >
              <List className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Removable active filter chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#456272] dark:text-[#A9C0CD]">Active filters:</span>
          {activeChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.onRemove}
              className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl bg-white/70 dark:bg-[#1A394C]/65 text-[#0C1E28] dark:text-[#F4F8FB] border border-[#0C1E28]/14 dark:border-white/20 text-xs font-medium cursor-pointer hover:bg-[#F5B700] hover:text-[#0B1820] hover:border-[#F5B700] transition-colors duration-150"
            >
              <span>{chip.label}</span>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ))}
          <Button variant="ghost" onClick={clearAll}>
            Clear all
          </Button>
        </div>
      )}

      {/* Responsive Split Layout: Sticky Hardware Filter Sidebar (3 cols) + Listings Canvas (9 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside
          aria-label="Phone filters"
          className={`lg:col-span-3 lg:sticky lg:top-6 rounded-2xl mobix-panel-specular p-4 sm:p-5 space-y-5 ${
            mobileFiltersOpen ? 'block mobix-msg-in' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between border-b border-[#0C1E28]/10 dark:border-white/14 pb-3">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#0C1E28] dark:text-[#F4F8FB]">
              Filter Inventory
            </span>
            {activeChips.length > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="text-xs font-semibold text-[#F5B700] hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-wider font-semibold text-[#456272] dark:text-[#A9C0CD]">
              Listing Type
            </p>
            <div className="flex flex-wrap gap-1.5">
              {LISTING_TYPES.map((item) => {
                const active = listingType === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setListingType(active ? undefined : item.value)}
                    className={`min-h-10 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-all duration-150 ${
                      active
                        ? 'bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] border-transparent'
                        : 'bg-white/55 dark:bg-white/6 text-[#264251] dark:text-[#C5D8E3] border-[#0C1E28]/12 dark:border-white/14 hover:border-[#C97D00] dark:hover:border-[#F5B700]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-wider font-semibold text-[#456272] dark:text-[#A9C0CD]">
              Brand
            </p>
            <div className="flex flex-wrap gap-1.5">
              {MARKETPLACE_BRANDS.map((b) => {
                const active = brand.toLowerCase() === b.toLowerCase();
                return (
                  <button
                    key={b}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBrand(active ? '' : b)}
                    className={`min-h-10 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-all duration-150 ${
                      active
                        ? 'bg-[#F5B700] text-[#0B1820] border-[#F5B700]'
                        : 'bg-white/55 dark:bg-white/6 text-[#264251] dark:text-[#C5D8E3] border-[#0C1E28]/12 dark:border-white/14 hover:border-[#C97D00] dark:hover:border-[#F5B700]'
                    }`}
                  >
                    {b}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-wider font-semibold text-[#456272] dark:text-[#A9C0CD]">
              Condition
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CONDITIONS.map((c) => {
                const active = condition === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCondition(active ? undefined : c)}
                    className={`min-h-10 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-all duration-150 ${
                      active
                        ? 'bg-[#0284C7] dark:bg-[#3B82F6] text-white border-[#0284C7] dark:border-[#3B82F6]'
                        : 'bg-white/55 dark:bg-white/6 text-[#264251] dark:text-[#C5D8E3] border-[#0C1E28]/12 dark:border-white/14 hover:border-[#0284C7] dark:hover:border-[#3B82F6]'
                    }`}
                  >
                    {CONDITION_LABELS[c]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-wider font-semibold text-[#456272] dark:text-[#A9C0CD]">
              RAM &amp; Storage
            </p>
            <div className="flex flex-wrap gap-1.5">
              {RAM_OPTIONS.map((size) => {
                const active = ramGb === size;
                return (
                  <button
                    key={`ram-${size}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRamGb(active ? undefined : size)}
                    className={`min-h-10 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-all duration-150 tabular-nums ${
                      active
                        ? 'bg-[#F5B700] text-[#0B1820] border-[#F5B700]'
                        : 'bg-white/55 dark:bg-white/6 text-[#264251] dark:text-[#C5D8E3] border-[#0C1E28]/12 dark:border-white/14 hover:border-[#C97D00] dark:hover:border-[#F5B700]'
                    }`}
                  >
                    {size}GB RAM
                  </button>
                );
              })}
              {STORAGE_OPTIONS.map((size) => {
                const active = storageGb === size;
                return (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStorageGb(active ? undefined : size)}
                    className={`min-h-10 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-all duration-150 tabular-nums ${
                      active
                        ? 'bg-[#F5B700] text-[#0B1820] border-[#F5B700]'
                        : 'bg-white/55 dark:bg-white/6 text-[#264251] dark:text-[#C5D8E3] border-[#0C1E28]/12 dark:border-white/14 hover:border-[#C97D00] dark:hover:border-[#F5B700]'
                    }`}
                  >
                    {size}GB
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-wider font-semibold text-[#456272] dark:text-[#A9C0CD]">
              Minimum Battery
            </p>
            <div className="flex flex-wrap gap-1.5">
              {BATTERY_CAPS.map((pct) => {
                const active = minBatteryPct === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMinBatteryPct(active ? undefined : pct)}
                    className={`min-h-10 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-all duration-150 tabular-nums ${
                      active
                        ? 'bg-[#0284C7] dark:bg-[#3B82F6] text-white border-[#0284C7] dark:border-[#3B82F6]'
                        : 'bg-white/55 dark:bg-white/6 text-[#264251] dark:text-[#C5D8E3] border-[#0C1E28]/12 dark:border-white/14 hover:border-[#0284C7] dark:hover:border-[#3B82F6]'
                    }`}
                  >
                    {pct}%+
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#0C1E28]/10 dark:border-white/14">
            <label
              htmlFor="browse-price-range"
              className="text-xs font-semibold text-[#0C1E28] dark:text-[#F4F8FB] flex items-center justify-between"
            >
              <span>Max price</span>
              <span className="font-mono text-[#C97D00] dark:text-[#F5B700] tabular-nums">
                {maxPriceInr ? `₹${maxPriceInr.toLocaleString('en-IN')}` : 'Any'}
              </span>
            </label>
            <input
              id="browse-price-range"
              type="range"
              min={25000}
              max={120000}
              step={5000}
              value={maxPriceInr ?? 120000}
              onChange={(e) => {
                const val = Number(e.target.value);
                setMaxPriceInr(val >= 120000 ? undefined : val);
              }}
              className="w-full accent-[#F5B700] cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="browse-location" className="font-mono text-[11px] uppercase tracking-wider font-semibold text-[#456272] dark:text-[#A9C0CD] block">
              Location
            </label>
            <input
              id="browse-location"
              type="text"
              value={locationQuery}
              onChange={(e) => setLocationQuery(e.target.value)}
              placeholder="City or state..."
              className="min-h-11 w-full rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/70 dark:bg-[#08151E]/55 px-3.5 text-xs text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#5B7888] dark:placeholder:text-[#8FB0C2] hover:border-[#0C1E28]/28 dark:hover:border-white/30 focus:border-[#C97D00] dark:focus:border-[#F5B700] transition-colors"
            />
          </div>
        </aside>

        {/* Results / Loading / Empty / Error */}
        <div className="lg:col-span-9 space-y-5">
          {simulatedError ? (
            <ErrorState
              description="Could not refresh listings. Please try again."
              onRetry={triggerRetry}
            />
          ) : isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {[0, 1, 2, 3].map((slot) => (
                <div key={slot} className="mobix-panel-specular rounded-2xl p-4 space-y-3">
                  <Skeleton slot="phone-image" className="h-44 w-full" label="Loading phone image" />
                  <Skeleton slot="battery-info" className="h-4 w-2/3" label="Loading battery info" />
                  <Skeleton className="h-5 w-1/2" />
                </div>
              ))}
            </div>
          ) : results.length === 0 ? (
            <EmptyState
              title="No phones match your filters"
              description="Try removing a brand, price, battery, or storage filter to view more listings."
              actionLabel="Clear all filters"
              onAction={clearAll}
            />
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {results.map((phone) => (
                <PhoneCard
                  key={phone.id}
                  phone={phone}
                  isWishlisted={wishlistIds.includes(phone.id)}
                  isCompared={compareIds.includes(phone.id)}
                  onOpenDetails={onOpenDetails}
                  onQuickView={onQuickView}
                  onToggleWishlist={onToggleWishlist}
                  onToggleCompare={onToggleCompare}
                  onAddToCart={onAddToCart}
                />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {results.map((phone) => {
                const primaryMedia = phone.media.find((item) => item.isPrimary) ?? phone.media[0];
                return (
                  <article
                    key={phone.id}
                    className="mobix-card-hover flex flex-col sm:flex-row gap-4 rounded-2xl mobix-panel-specular overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenDetails(phone)}
                      className="sm:w-52 shrink-0 text-left cursor-pointer mobix-studio-pedestal border-b sm:border-b-0 sm:border-r border-[#0C1E28]/10 dark:border-white/12"
                      aria-label={`View details for ${phone.title}`}
                    >
                      <PhoneImage
                        src={primaryMedia?.url}
                        alt={primaryMedia?.altText ?? phone.title}
                        title={phone.model}
                      />
                    </button>
                    <div className="flex-1 p-5 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                          {(phone.isDemo || phone.isMockData) && (
                            <span className="inline-block mr-2 font-mono font-bold tracking-wider text-[10px] uppercase text-[#C97D00] dark:text-[#F5B700]">
                              DEMO ·
                            </span>
                          )}
                          {phone.brand} · {CONDITION_LABELS[phone.conditionGrade]} · {phone.ramGb}GB /{' '}
                          {phone.storageGb}GB · {phone.color}
                          {phone.location ? ` · ${phone.location}` : ''}
                        </p>
                        <h3 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                          <button
                            type="button"
                            onClick={() => onOpenDetails(phone)}
                            className="text-left hover:text-[#C97D00] dark:hover:text-[#F5B700] transition-colors duration-150 cursor-pointer"
                          >
                            {phone.title}
                          </button>
                        </h3>
                        <BatteryReadout battery={phone.battery} compact />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#0C1E28]/10 dark:border-white/12">
                        <span className="text-xl font-extrabold font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">
                          {formatMoney(phone.price)}
                        </span>
                        <div className="flex flex-wrap gap-2">
                          <Button variant="secondary" onClick={() => onToggleCompare(phone)}>
                            {compareIds.includes(phone.id) ? 'In compare' : 'Compare'}
                          </Button>
                          <Button variant="primary" onClick={() => onOpenDetails(phone)}>
                            View details
                          </Button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

