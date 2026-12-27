import {
  ChevronDown,
  ChevronUp,
  Edit3,
  Eye,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  XCircle,
  CheckCircle2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { DemoListingSeedItem } from '../../data/demoCatalogSeed.ts';
import {
  DEFAULT_ADMIN_LISTING_FILTERS,
  extractAdminBrands,
  filterAndSortAdminListings,
  formatAdminStatusLabel,
  formatBatterySourceLabel,
  groupAdminListingsByBrand,
  normalizeAdminListings,
  type AdminConditionFilter,
  type AdminListingFilterState,
  type AdminListingItem,
  type AdminListingSort,
  type AdminSourceFilter,
  type AdminStatusFilter,
} from '../../lib/adminListings.ts';
import type { PhoneListing } from '../../types/domain.ts';
import { Button, Card, EmptyState } from '../ui/index.ts';

interface AdminMobileListingsPanelProps {
  realPhones: readonly PhoneListing[];
  demoItems: readonly DemoListingSeedItem[];
  busy: boolean;
  onUpdateRealStatus: (phoneId: string, status: PhoneListing['status']) => Promise<void>;
  onDeleteReal: (phoneId: string, title: string) => Promise<void>;
  onToggleDemoActive: (item: DemoListingSeedItem) => Promise<void>;
  onEditDemo: (item: DemoListingSeedItem) => void;
  onDeleteDemo: (item: DemoListingSeedItem) => Promise<void>;
}

function statusTextTone(status: AdminListingItem['status']): string {
  switch (status) {
    case 'available':
      return 'text-emerald-700 dark:text-[#4ADE80]';
    case 'pending_review':
      return 'text-[#B47A00] dark:text-[#F5B700]';
    case 'rejected':
      return 'text-rose-700 dark:text-[#FB7185]';
    default:
      return 'text-[#456272] dark:text-[#A9C0CD]';
  }
}

export function AdminMobileListingsPanel({
  realPhones,
  demoItems,
  busy,
  onUpdateRealStatus,
  onDeleteReal,
  onToggleDemoActive,
  onEditDemo,
  onDeleteDemo,
}: AdminMobileListingsPanelProps) {
  const [filters, setFilters] = useState<AdminListingFilterState>(DEFAULT_ADMIN_LISTING_FILTERS);
  const [inspectedKey, setInspectedKey] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const allNormalized = useMemo(
    () => normalizeAdminListings(realPhones, demoItems),
    [realPhones, demoItems]
  );

  const allBrands = useMemo(() => extractAdminBrands(allNormalized), [allNormalized]);

  const filteredItems = useMemo(
    () => filterAndSortAdminListings(allNormalized, filters),
    [allNormalized, filters]
  );

  const brandGroups = useMemo(
    () => groupAdminListingsByBrand(filteredItems),
    [filteredItems]
  );

  const totalPendingCount = useMemo(
    () => allNormalized.filter((i) => i.status === 'pending_review').length,
    [allNormalized]
  );

  const hasActiveFilter =
    filters.query.trim() !== '' ||
    filters.source !== 'all' ||
    filters.status !== 'all' ||
    filters.brand !== '' ||
    filters.condition !== 'all' ||
    filters.sort !== 'newest';

  const scrollToBrandSection = (slug: string) => {
    const el = document.getElementById(`admin-brand-${slug}`);
    if (!el) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-5">
      {/* Top KPI & Source Switcher Row */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
              Mobile Listings Inspector
            </h2>
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD] flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
              <span>{allNormalized.length} total</span>
              <span aria-hidden="true">·</span>
              <span className={totalPendingCount > 0 ? 'font-semibold text-[#B47A00] dark:text-[#F5B700]' : ''}>
                {totalPendingCount} pending review
              </span>
              <span aria-hidden="true">·</span>
              <span>{realPhones.length} Real</span>
              <span aria-hidden="true">·</span>
              <span>{demoItems.length} Demo</span>
              <span aria-hidden="true">·</span>
              <span>{allBrands.length} brands</span>
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter by listing source"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0C1E28]/6 dark:bg-white/6 border border-[#0C1E28]/10 dark:border-white/10 self-start lg:self-auto"
          >
            {(
              [
                { id: 'all', label: `All (${allNormalized.length})` },
                { id: 'real', label: `Real (${realPhones.length})` },
                { id: 'demo', label: `Demo (${demoItems.length})` },
              ] as const satisfies ReadonlyArray<{ id: AdminSourceFilter; label: string }>
            ).map((opt) => {
              const active = filters.source === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilters((prev) => ({ ...prev, source: opt.id }))}
                  className={`min-h-9 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B47A00] dark:focus-visible:ring-[#F5B700] ${
                    active
                      ? 'bg-[#0C1E28] text-white dark:bg-[#F5B700] dark:text-[#0B1820] font-bold shadow-sm'
                      : 'text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-[#F4F8FB]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search + 4 Filter Controls (Status, Brand, Condition, Sort) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="relative sm:col-span-2 lg:col-span-4">
            <Search
              className="h-4 w-4 text-[#66808E] dark:text-[#86A1B0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search mobile listings"
              value={filters.query}
              onChange={(e) => setFilters((prev) => ({ ...prev, query: e.target.value }))}
              placeholder="Search model, brand, seller, city..."
              className="w-full min-h-11 rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/80 dark:bg-[#08151E]/60 pl-10 pr-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#66808E] dark:placeholder:text-[#86A1B0] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="Filter by approval status"
              value={filters.status}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, status: e.target.value as AdminStatusFilter }))
              }
              className="w-full min-h-11 rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/80 dark:bg-[#08151E]/60 px-3 text-sm text-[#0C1E28] dark:text-[#F4F8FB] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="pending_review">Pending Review</option>
              <option value="available">Available / Active</option>
              <option value="inactive">Inactive (Demo)</option>
              <option value="rejected">Rejected</option>
              <option value="reserved">Reserved</option>
              <option value="sold">Sold</option>
              <option value="archived">Archived</option>
              <option value="draft">Draft</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="Filter by brand"
              value={filters.brand}
              onChange={(e) => setFilters((prev) => ({ ...prev, brand: e.target.value }))}
              className="w-full min-h-11 rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/80 dark:bg-[#08151E]/60 px-3 text-sm text-[#0C1E28] dark:text-[#F4F8FB] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
            >
              <option value="">All Brands ({allBrands.length})</option>
              {allBrands.map((b) => (
                <option key={b.brand} value={b.brand}>
                  {b.brand} ({b.count})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="Filter by condition type"
              value={filters.condition}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, condition: e.target.value as AdminConditionFilter }))
              }
              className="w-full min-h-11 rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/80 dark:bg-[#08151E]/60 px-3 text-sm text-[#0C1E28] dark:text-[#F4F8FB] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
            >
              <option value="all">All Conditions</option>
              <option value="new">New</option>
              <option value="refurbished">Refurbished</option>
              <option value="used">Used</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="Sort mobile listings"
              value={filters.sort}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, sort: e.target.value as AdminListingSort }))
              }
              className="w-full min-h-11 rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/80 dark:bg-[#08151E]/60 px-3 text-sm text-[#0C1E28] dark:text-[#F4F8FB] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
            >
              <option value="newest">Newest First</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="brand_asc">Brand A–Z</option>
            </select>
          </div>
        </div>

        {/* Active filter reset + Brand Jump Bar */}
        <div className="flex flex-col gap-3 pt-2 border-t border-[#0C1E28]/10 dark:border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#456272] dark:text-[#A9C0CD] tabular-nums">
              Showing {filteredItems.length} listing{filteredItems.length === 1 ? '' : 's'} across{' '}
              {brandGroups.length} brand section{brandGroups.length === 1 ? '' : 's'}
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setFilters(DEFAULT_ADMIN_LISTING_FILTERS);
                  setInspectedKey(null);
                }}
                className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-lg font-semibold text-[#A36900] dark:text-[#F5B700] hover:bg-[#0C1E28]/6 dark:hover:bg-white/8 cursor-pointer transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear filters</span>
              </button>
            )}
          </div>

          {brandGroups.length > 0 && (
            <nav
              aria-label="Jump to brand section"
              className="flex flex-wrap items-center gap-1.5"
            >
              <span className="text-[11px] font-medium text-[#66808E] dark:text-[#86A1B0] mr-1">
                Brands:
              </span>
              {brandGroups.map((group) => (
                <button
                  key={group.brand}
                  type="button"
                  onClick={() => scrollToBrandSection(group.slug)}
                  className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-lg border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/60 text-xs font-medium text-[#1F3A47] dark:text-[#DCE8EF] hover:border-[#B47A00] dark:hover:border-[#F5B700] hover:text-[#0C1E28] dark:hover:text-[#F4F8FB] whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 tabular-nums"
                >
                  <span>{group.brand}</span>
                  <span className="font-mono text-[11px] text-[#456272] dark:text-[#A9C0CD]">
                    ({group.count})
                  </span>
                  {group.pendingCount > 0 && (
                    <span className="font-mono text-[11px] font-semibold text-[#B47A00] dark:text-[#F5B700]">
                      · {group.pendingCount} pending
                    </span>
                  )}
                </button>
              ))}
            </nav>
          )}
        </div>
      </Card>

      {/* Grouped Brand Sections Below */}
      {brandGroups.length === 0 ? (
        <EmptyState
          title="No matching mobile listings"
          description={
            allNormalized.length === 0
              ? 'No real seller phones or demo listings are loaded yet.'
              : 'Try adjusting your search query or clearing the active Status, Brand, Condition, or Source filters.'
          }
          actionLabel={hasActiveFilter ? 'Clear filters' : undefined}
          onAction={
            hasActiveFilter
              ? () => {
                  setFilters(DEFAULT_ADMIN_LISTING_FILTERS);
                  setInspectedKey(null);
                }
              : undefined
          }
        />
      ) : (
        <div className="space-y-8">
          {brandGroups.map((group) => (
            <section
              key={group.brand}
              id={`admin-brand-${group.slug}`}
              className="scroll-mt-24 space-y-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-[#0C1E28]/12 dark:border-white/12">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <h3 className="text-lg font-bold tracking-tight text-[#0C1E28] dark:text-[#F4F8FB]">
                    {group.brand}
                  </h3>
                  <span className="text-xs font-mono text-[#456272] dark:text-[#A9C0CD] tabular-nums">
                    {group.count} listing{group.count === 1 ? '' : 's'}
                    {group.realCount > 0 ? ` · ${group.realCount} real` : ''}
                    {group.demoCount > 0 ? ` · ${group.demoCount} demo` : ''}
                  </span>
                </div>
                {group.pendingCount > 0 && (
                  <span className="text-xs font-mono font-semibold text-[#B47A00] dark:text-[#F5B700] tabular-nums">
                    {group.pendingCount} awaiting review
                  </span>
                )}
              </div>

              <div className="space-y-3">
                {group.items.map((item) => {
                  const isInspected = inspectedKey === item.key;
                  const imageFailed = Boolean(failedImages[item.key]) || !item.imageUrl;

                  return (
                    <Card key={item.key} className="p-4 sm:p-5">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span
                              className={`font-mono font-bold uppercase ${
                                item.source === 'real'
                                  ? 'text-sky-700 dark:text-[#60A5FA]'
                                  : 'text-[#A36900] dark:text-[#F5B700]'
                              }`}
                            >
                              {item.source === 'real' ? 'REAL' : 'DEMO'}
                            </span>
                            <span className="text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                            <span className={`font-mono font-semibold uppercase ${statusTextTone(item.status)}`}>
                              {formatAdminStatusLabel(item.status)}
                            </span>
                            <span className="text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                            <span className="capitalize text-[#456272] dark:text-[#A9C0CD]">
                              {item.listingType}
                            </span>
                            <span className="text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                            <span className="capitalize text-[#456272] dark:text-[#A9C0CD]">
                              {item.conditionGrade}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <h4 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                              {item.title}
                            </h4>
                            <span className="text-sm font-extrabold font-mono text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                              {item.priceLabel}
                            </span>
                          </div>

                          <p className="text-xs text-[#456272] dark:text-[#A9C0CD] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                            <span>{item.ramGb}GB / {item.storageGb}GB</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Battery:{' '}
                              {item.batteryHealthPct !== null ? `${item.batteryHealthPct}%` : 'Not listed'}{' '}
                              ({formatBatterySourceLabel(item.batterySource)})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Seller: {item.sellerName} ({item.sellerLocation})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Stock: {item.stockQty}</span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Button
                            variant="secondary"
                            aria-expanded={isInspected}
                            onClick={() =>
                              setInspectedKey((prev) => (prev === item.key ? null : item.key))
                            }
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isInspected ? 'Hide details' : 'Inspect'}</span>
                            {isInspected ? (
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </Button>

                          {item.source === 'real' ? (
                            <>
                              {item.status !== 'available' && (
                                <Button
                                  variant="primary"
                                  disabled={busy}
                                  onClick={() => void onUpdateRealStatus(item.id, 'available')}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Approve</span>
                                </Button>
                              )}
                              {item.status !== 'rejected' && (
                                <Button
                                  variant="secondary"
                                  disabled={busy}
                                  onClick={() => void onUpdateRealStatus(item.id, 'rejected')}
                                >
                                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Reject</span>
                                </Button>
                              )}
                              <Button
                                variant="danger"
                                disabled={busy}
                                onClick={() => void onDeleteReal(item.id, item.title)}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Delete</span>
                              </Button>
                            </>
                          ) : (
                            item.rawDemo && (
                              <>
                                <Button
                                  variant="secondary"
                                  disabled={busy}
                                  onClick={() => onEditDemo(item.rawDemo!)}
                                >
                                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Edit</span>
                                </Button>
                                <Button
                                  variant="secondary"
                                  disabled={busy}
                                  onClick={() => void onToggleDemoActive(item.rawDemo!)}
                                >
                                  {item.rawDemo.isActive ? 'Deactivate' : 'Activate'}
                                </Button>
                                <Button
                                  variant="danger"
                                  disabled={busy}
                                  onClick={() => void onDeleteDemo(item.rawDemo!)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Delete</span>
                                </Button>
                              </>
                            )
                          )}
                        </div>
                      </div>

                      {/* Inline Quick-Inspect Panel (No nested card borders, zero animation on specs/battery) */}
                      {isInspected && (
                        <div className="mt-4 pt-4 border-t border-[#0C1E28]/10 dark:border-white/10 grid grid-cols-1 md:grid-cols-12 gap-5">
                          <div className="md:col-span-3">
                            <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#0C1E28]/5 dark:bg-white/5 border border-[#0C1E28]/10 dark:border-white/10 flex items-center justify-center">
                              {imageFailed ? (
                                <div className="flex flex-col items-center justify-center gap-2 p-4 text-center text-[#456272] dark:text-[#A9C0CD]">
                                  <Smartphone className="h-8 w-8 opacity-65" aria-hidden="true" />
                                  <span className="text-xs font-medium">{item.model}</span>
                                </div>
                              ) : (
                                <img
                                  src={item.imageUrl}
                                  alt={item.imageAlt}
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setFailedImages((prev) => ({ ...prev, [item.key]: true }))
                                  }
                                  className="h-full w-full object-cover"
                                />
                              )}
                            </div>
                          </div>

                          <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                            <div className="space-y-1.5">
                              <p className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                                Hardware Specifications
                              </p>
                              <dl className="space-y-1 text-[#456272] dark:text-[#A9C0CD] tabular-nums">
                                <div className="flex justify-between gap-2">
                                  <dt>RAM / Storage</dt>
                                  <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB]">
                                    {item.ramGb} GB / {item.storageGb} GB
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt>Color</dt>
                                  <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB]">
                                    {item.color}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt>Processor</dt>
                                  <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB] text-right">
                                    {item.processor}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt>Display</dt>
                                  <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB] text-right">
                                    {item.displaySpec}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt>Camera</dt>
                                  <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB] text-right">
                                    {item.cameraSpec}
                                  </dd>
                                </div>
                              </dl>
                            </div>

                            <div className="space-y-1.5">
                              <p className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                                Battery, Warranty &amp; Stock
                              </p>
                              <dl className="space-y-1 text-[#456272] dark:text-[#A9C0CD] tabular-nums">
                                <div className="flex justify-between gap-2">
                                  <dt>Battery Health</dt>
                                  <dd className="font-mono font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                                    {item.batteryHealthPct !== null ? `${item.batteryHealthPct}%` : 'Not listed'}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt>Battery Source</dt>
                                  <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB] text-right">
                                    {formatBatterySourceLabel(item.batterySource)}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt>Capacity</dt>
                                  <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB]">
                                    {item.batteryCapacityMah ? `${item.batteryCapacityMah} mAh` : 'Not listed'}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt>Warranty</dt>
                                  <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB] text-right">
                                    {item.warrantySummary}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt>Negotiable</dt>
                                  <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB]">
                                    {item.isNegotiable ? 'Yes' : 'Fixed price'}
                                  </dd>
                                </div>
                              </dl>
                            </div>

                            <div className="space-y-1.5">
                              <p className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                                Seller &amp; Record Source
                              </p>
                              <dl className="space-y-1 text-[#456272] dark:text-[#A9C0CD] tabular-nums">
                                <div className="flex justify-between gap-2">
                                  <dt>Seller</dt>
                                  <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB] inline-flex items-center gap-1 text-right">
                                    <span>{item.sellerName}</span>
                                    {item.sellerVerified && (
                                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-700 dark:text-[#4ADE80]" aria-label="Verified seller" />
                                    )}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt>Seller Type</dt>
                                  <dd className="font-medium capitalize text-[#0C1E28] dark:text-[#F4F8FB]">
                                    {item.sellerType.replace('_', ' ')}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt>Location</dt>
                                  <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB]">
                                    {item.sellerLocation}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt>Delivery</dt>
                                  <dd className="font-medium capitalize text-[#0C1E28] dark:text-[#F4F8FB]">
                                    {item.deliveryMode}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt>Collection</dt>
                                  <dd className="font-mono text-[#0C1E28] dark:text-[#F4F8FB]">
                                    {item.source === 'real' ? 'phones (Real)' : 'demoListings (Demo)'}
                                  </dd>
                                </div>
                              </dl>
                            </div>

                            {item.description && (
                              <div className="sm:col-span-3 pt-2 border-t border-[#0C1E28]/8 dark:border-white/8 text-[#314E5E] dark:text-[#C8DCE6] leading-relaxed">
                                {item.description}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
