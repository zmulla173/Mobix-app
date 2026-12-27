import {
  ArrowLeftRight,
  ArrowRight,
  Columns2,
  LayoutGrid,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { MonsUnmaskHero } from '../../components/hero/MonsUnmaskHero.tsx';
import { BatteryReadout } from '../../components/phones/BatteryReadout.tsx';
import { PhoneCard } from '../../components/phones/PhoneCard.tsx';
import { PhoneImage } from '../../components/phones/PhoneImage.tsx';
import { Button, Notice } from '../../components/ui/index.ts';
import { useTheme } from '../../hooks/useTheme.tsx';
import {
  resolveBrandAccent,
  resolveListingTypeTone,
  resolvePhoneSwatchHex,
  resolveShowcaseTheme,
} from '../../config/colorSwatch.ts';
import { formatMoney } from '../../config/regions.ts';
import { BRANDS, CONDITION_LABELS, MOCK_BANNERS } from '../../data/mockCatalog.ts';
import { buildSearchSuggestions } from '../../services/mockPhoneRepository.ts';
import type { EffectiveRole } from '../../config/routeAccess.ts';
import type { ListingType, PhoneListing } from '../../types/domain.ts';

interface HomePageProps {
  phones: readonly PhoneListing[];
  recentlyViewed: readonly PhoneListing[];
  wishlistIds: readonly string[];
  compareIds: readonly string[];
  cartCount?: number;
  catalogSource?: 'mock' | 'firestore';
  onSearchSubmit: (query: string) => void;
  onSelectBrand: (brand: string) => void;
  onQuickFilter?: (opts: { listingType?: ListingType; maxPriceInr?: number; brand?: string }) => void;
  onOpenBrowse: () => void;
  onOpenSell: () => void;
  onOpenDemoSeller?: () => void;
  onOpenExchange?: () => void;
  onOpenCompare?: () => void;
  onOpenDetails: (phone: PhoneListing) => void;
  onQuickView: (phone: PhoneListing) => void;
  onToggleWishlist: (phone: PhoneListing) => void;
  onToggleCompare: (phone: PhoneListing) => void;
  onAddToCart?: (phone: PhoneListing) => void;
  onHeroMediaReady?: () => void;
  effectiveRole?: EffectiveRole;
  onOpenRoleWorkspace?: () => void;
}

type FeaturedTab = 'all' | 'new' | 'refurbished' | 'under50k';
type FeaturedLayout = 'grid' | 'split';

export function HomePage({
  phones,
  recentlyViewed,
  wishlistIds,
  compareIds,
  cartCount = 0,
  catalogSource = 'mock',
  onSearchSubmit,
  onSelectBrand,
  onQuickFilter,
  onOpenBrowse,
  onOpenSell,
  onOpenDemoSeller,
  onOpenExchange,
  onOpenCompare,
  onOpenDetails,
  onQuickView,
  onToggleWishlist,
  onToggleCompare,
  onAddToCart,
  onHeroMediaReady,
  effectiveRole = 'guest',
  onOpenRoleWorkspace,
}: HomePageProps) {
  const { isDark } = useTheme();
  const [query, setQuery] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [featuredTab, setFeaturedTab] = useState<FeaturedTab>('all');
  const [featuredLayout, setFeaturedLayout] = useState<FeaturedLayout>('grid');
  const [splitPhoneId, setSplitPhoneId] = useState<string | null>(null);

  // Interactive Hero Quick-Finder Glass Card state
  const [finderType, setFinderType] = useState<ListingType | 'all'>('all');
  const [finderBrand, setFinderBrand] = useState<string>('all');
  const [finderBudget, setFinderBudget] = useState<number>(0);

  const finderMatches = useMemo(() => {
    return phones.filter((phone) => {
      if (finderType !== 'all' && phone.listingType !== finderType) return false;
      if (finderBrand !== 'all' && phone.brand.toLowerCase() !== finderBrand.toLowerCase()) {
        return false;
      }
      if (finderBudget > 0 && phone.price.amountMinor > finderBudget * 100) return false;
      return true;
    });
  }, [phones, finderType, finderBrand, finderBudget]);

  const finderLowestPrice = useMemo(() => {
    if (finderMatches.length === 0) return null;
    return finderMatches.reduce((min, p) => (p.price.amountMinor < min.price.amountMinor ? p : min));
  }, [finderMatches]);

  const suggestions = useMemo(
    () => buildSearchSuggestions(phones, query, 5),
    [phones, query]
  );

  const popularPhones = useMemo(() => phones.slice(0, 8), [phones]);
  const featuredFiltered = useMemo(() => {
    if (featuredTab === 'new') return phones.filter((p) => p.listingType === 'new').slice(0, 8);
    if (featuredTab === 'refurbished') {
      return phones.filter((p) => p.listingType === 'refurbished').slice(0, 8);
    }
    if (featuredTab === 'under50k') {
      return phones.filter((p) => p.price.amountMinor <= 5000000).slice(0, 8);
    }
    return popularPhones;
  }, [featuredTab, phones, popularPhones]);

  const splitSpotlight = useMemo(() => {
    if (featuredFiltered.length === 0) return undefined;
    return featuredFiltered.find((p) => p.id === splitPhoneId) ?? featuredFiltered[0];
  }, [featuredFiltered, splitPhoneId]);

  const categoryCounts = useMemo(
    () => ({
      new: phones.filter((p) => p.listingType === 'new').length,
      refurbished: phones.filter((p) => p.listingType === 'refurbished').length,
      used: phones.filter((p) => p.listingType === 'used').length,
      under50k: phones.filter((p) => p.price.amountMinor <= 5000000).length,
    }),
    [phones]
  );

  const banner = MOCK_BANNERS[0];

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setSuggestionsOpen(false);
    onSearchSubmit(query.trim());
  };

  const handleScrollToCatalog = useCallback(() => {
    const el = document.getElementById('mobix-catalog-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const quickFinderDock = (
    <div className="flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-4">
      <div className="flex items-center justify-between lg:justify-start gap-3 shrink-0">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3B596A] dark:text-[#B5CDD8] whitespace-nowrap">
          Quick Finder
        </span>
        {(finderType !== 'all' || finderBrand !== 'all' || finderBudget > 0) && (
          <button
            type="button"
            onClick={() => {
              setFinderType('all');
              setFinderBrand('all');
              setFinderBudget(0);
            }}
            className="text-[11px] font-mono uppercase tracking-wider text-[#C97D00] dark:text-[#F5B700] hover:underline cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
        <label className="sr-only" htmlFor="finder-type">Condition type</label>
        <select
          id="finder-type"
          value={finderType}
          onChange={(e) => setFinderType(e.target.value as ListingType | 'all')}
          aria-label="Filter by condition type"
          className="w-full min-h-11 rounded-xl border border-[#0C1E28]/12 dark:border-white/14 bg-white/75 dark:bg-[#0F232F]/80 px-3 text-xs font-semibold text-[#0C1E28] dark:text-white cursor-pointer focus:border-[#C97D00] dark:focus:border-[#F5B700]"
        >
          <option value="all">Any condition</option>
          <option value="new">New sealed</option>
          <option value="refurbished">Refurbished</option>
          <option value="used">Verified used</option>
        </select>

        <label className="sr-only" htmlFor="finder-brand">Brand</label>
        <select
          id="finder-brand"
          value={finderBrand}
          onChange={(e) => setFinderBrand(e.target.value)}
          aria-label="Filter by brand"
          className="w-full min-h-11 rounded-xl border border-[#0C1E28]/12 dark:border-white/14 bg-white/75 dark:bg-[#0F232F]/80 px-3 text-xs font-semibold text-[#0C1E28] dark:text-white cursor-pointer focus:border-[#C97D00] dark:focus:border-[#F5B700]"
        >
          <option value="all">All brands</option>
          {BRANDS.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        <label className="sr-only" htmlFor="finder-budget">Max budget</label>
        <select
          id="finder-budget"
          value={finderBudget}
          onChange={(e) => setFinderBudget(Number(e.target.value))}
          aria-label="Filter by maximum budget"
          className="w-full min-h-11 rounded-xl border border-[#0C1E28]/12 dark:border-white/14 bg-white/75 dark:bg-[#0F232F]/80 px-3 text-xs font-semibold text-[#0C1E28] dark:text-white cursor-pointer focus:border-[#C97D00] dark:focus:border-[#F5B700]"
        >
          <option value={0}>Any budget</option>
          <option value={35000}>Under ₹35,000</option>
          <option value={50000}>Under ₹50,000</option>
          <option value={80000}>Under ₹80,000</option>
          <option value={120000}>Under ₹1,20,000</option>
        </select>
      </div>

      <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0">
        <div className="text-left lg:text-right">
          <p className="font-mono text-sm font-bold text-[#0C1E28] dark:text-white tabular-nums leading-tight">
            {finderLowestPrice ? formatMoney(finderLowestPrice.price) : '—'}
          </p>
          <p className="font-mono text-[10px] text-[#456272] dark:text-[#A9C0CD] tabular-nums uppercase tracking-wider">
            {finderMatches.length} {finderMatches.length === 1 ? 'match' : 'matches'}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onQuickFilter
              ? onQuickFilter({
                  listingType: finderType === 'all' ? undefined : finderType,
                  brand: finderBrand === 'all' ? undefined : finderBrand,
                  maxPriceInr: finderBudget > 0 ? finderBudget : undefined,
                })
              : onOpenBrowse()
          }
          className="inline-flex items-center gap-1.5 min-h-11 px-5 rounded-xl bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shadow-sm"
        >
          <span>Explore Matches</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-12">
      <div className="space-y-5">
        {/* Adaptive Studio 3D Flagship Showcase (non-glass) */}
        <MonsUnmaskHero
          totalListings={phones.length}
          onOpenBrowse={onOpenBrowse}
          onScrollToCatalog={handleScrollToCatalog}
          onMediaReady={onHeroMediaReady}
        />

        {/* Standalone Quick Finder bar right below the hero */}
        <div className="mobix-panel-specular rounded-2xl px-4 py-4 sm:px-6">
          {quickFinderDock}
        </div>
      </div>

      {/* Crisp frosted glass search bar + filter trigger */}
      <div id="mobix-catalog-section" className="scroll-mt-6 space-y-12">
      <form
        onSubmit={handleSubmit}
        style={{ animationDelay: '40ms' }}
        className="mobix-stagger-in relative flex items-center gap-3"
        role="search"
        aria-label="Search phones"
      >
        <div className="relative flex-1">
          <label htmlFor="home-search" className="sr-only">
            Search smartphones by brand, model, or specs
          </label>
          <input
            id="home-search"
            type="search"
            value={query}
            onFocus={() => setSuggestionsOpen(true)}
            onBlur={() => window.setTimeout(() => setSuggestionsOpen(false), 150)}
            onChange={(event) => {
              setQuery(event.target.value);
              setSuggestionsOpen(true);
            }}
            placeholder="Search smartphones by brand, model, RAM, or storage... (⌘K)"
            className="w-full min-h-12 pl-4 pr-11 rounded-2xl border border-[#0C1E28]/14 dark:border-white/18 bg-white/62 dark:bg-[#0B1A24]/56 backdrop-blur-xl text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#5B7888] dark:placeholder:text-[#8FB0C2] hover:border-[#0C1E28]/28 dark:hover:border-white/32 focus:border-[#C97D00] dark:focus:border-[#F5B700] focus:ring-2 focus:ring-[#F5B700]/20 transition-all duration-150 shadow-sm"
          />
          <button
            type="submit"
            aria-label="Run search"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center h-9 w-9 rounded-lg text-[#456272] dark:text-[#A9C0CD] hover:text-[#C97D00] dark:hover:text-[#F5B700] cursor-pointer transition-colors"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>

          {suggestionsOpen && suggestions.length > 0 && (
            <ul
              role="listbox"
              aria-label="Search suggestions"
              className="mobix-msg-in absolute left-0 right-0 top-[calc(100%+6px)] z-20 rounded-2xl border border-[#0C1E28]/14 dark:border-white/18 bg-white/88 dark:bg-[#0C1E29]/88 backdrop-blur-2xl divide-y divide-[#0C1E28]/8 dark:divide-white/10 shadow-2xl overflow-hidden"
            >
              {suggestions.map((suggestion) => (
                <li key={suggestion}>
                  <button
                    type="button"
                    onMouseDown={(event) => {
                      event.preventDefault();
                      setQuery(suggestion);
                      setSuggestionsOpen(false);
                      onSearchSubmit(suggestion);
                    }}
                    className="group w-full text-left px-4 min-h-12 text-sm text-[#0C1E28] dark:text-[#F4F8FB] hover:bg-white/70 dark:hover:bg-white/10 cursor-pointer flex items-center justify-between transition-colors duration-150"
                  >
                    <span>{suggestion}</span>
                    <ArrowRight
                      className="h-4 w-4 text-[#456272] dark:text-[#A9C0CD] transition-transform duration-150 group-hover:translate-x-1 group-hover:text-[#C97D00] dark:group-hover:text-[#F5B700]"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenBrowse}
          aria-label="Open browse filters"
          title="Filter phones"
          className="inline-flex items-center justify-center h-12 w-12 rounded-2xl border border-[#0C1E28]/14 dark:border-white/18 bg-white/62 dark:bg-[#0B1A24]/56 backdrop-blur-xl text-[#0C1E28] dark:text-[#F4F8FB] hover:bg-[#0C1E28] hover:text-white dark:hover:bg-white dark:hover:text-[#0B1820] transition-all duration-150 cursor-pointer shrink-0 shadow-sm"
        >
          <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
        </button>
      </form>

      {/* Interactive Hardware-Tinted Category Bento Grid */}
      <section aria-label="Quick explore categories" style={{ animationDelay: '140ms' }} className="mobix-stagger-in space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#456272] dark:text-[#A9C0CD]">
            Quick explore · Curated segments
          </p>
          <button
            type="button"
            onClick={onOpenBrowse}
            className="text-xs font-semibold text-[#264251] dark:text-[#D7E6EE] hover:text-[#C97D00] dark:hover:text-[#F5B700] transition-colors cursor-pointer"
          >
            All filters →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            {
              title: 'New Sealed',
              subtitle: 'Factory boxed handsets',
              count: categoryCounts.new,
              eyebrowColor: 'text-[#15803D] dark:text-[#86EFAC]',
              wash: isDark
                ? 'linear-gradient(145deg, rgba(22,163,74,0.12) 0%, rgba(11,26,36,0.52) 72%)'
                : 'linear-gradient(145deg, rgba(22,163,74,0.1) 0%, rgba(255,255,255,0.68) 72%)',
              barColor: '#22C55E',
              opts: { listingType: 'new' as ListingType },
            },
            {
              title: 'Refurbished',
              subtitle: 'Multi-point inspected builds',
              count: categoryCounts.refurbished,
              eyebrowColor: 'text-[#1D4ED8] dark:text-[#93C5FD]',
              wash: isDark
                ? 'linear-gradient(145deg, rgba(59,130,246,0.13) 0%, rgba(11,26,36,0.52) 72%)'
                : 'linear-gradient(145deg, rgba(59,130,246,0.1) 0%, rgba(255,255,255,0.68) 72%)',
              barColor: '#3B82F6',
              opts: { listingType: 'refurbished' as ListingType },
            },
            {
              title: 'Verified Used',
              subtitle: 'Direct seller & owner phones',
              count: categoryCounts.used,
              eyebrowColor: 'text-[#A36900] dark:text-[#FDE68A]',
              wash: isDark
                ? 'linear-gradient(145deg, rgba(245,183,0,0.13) 0%, rgba(11,26,36,0.52) 72%)'
                : 'linear-gradient(145deg, rgba(245,183,0,0.12) 0%, rgba(255,255,255,0.68) 72%)',
              barColor: '#D97706',
              opts: { listingType: 'used' as ListingType },
            },
            {
              title: 'Under ₹50,000',
              subtitle: 'High-value flagship picks',
              count: categoryCounts.under50k,
              eyebrowColor: 'text-[#B45309] dark:text-[#F5B700]',
              wash: isDark
                ? 'linear-gradient(145deg, rgba(245,183,0,0.16) 0%, rgba(11,26,36,0.56) 72%)'
                : 'linear-gradient(145deg, rgba(217,119,6,0.12) 0%, rgba(255,255,255,0.68) 72%)',
              barColor: '#F5B700',
              opts: { maxPriceInr: 50000 },
            },
          ].map((tile) => (
            <button
              key={tile.title}
              type="button"
              onClick={() => (onQuickFilter ? onQuickFilter(tile.opts) : onOpenBrowse())}
              style={{ background: tile.wash }}
              className="group mobix-bento-card mobix-panel-specular relative text-left rounded-2xl p-5 cursor-pointer flex flex-col justify-between min-h-[126px]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className={`font-mono text-[10px] font-semibold uppercase tracking-[0.14em] tabular-nums ${tile.eyebrowColor}`}>
                    {tile.count} {tile.count === 1 ? 'listing' : 'listings'}
                  </p>
                  <h2 className="font-display text-base font-semibold tracking-tight text-[#0C1E28] dark:text-[#F4F8FB]">
                    {tile.title}
                  </h2>
                </div>
                <span className="h-9 w-9 rounded-xl bg-[#0C1E28]/6 dark:bg-white/10 border border-[#0C1E28]/10 dark:border-white/14 grid place-items-center text-[#0C1E28] dark:text-white group-hover:bg-[#F5B700] group-hover:border-[#F5B700] group-hover:text-[#0B1820] transition-colors duration-200 shrink-0">
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </div>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD] mt-3">{tile.subtitle}</p>
              <span
                aria-hidden="true"
                className="mobix-bar-reveal absolute bottom-0 inset-x-0 h-[2px]"
                style={{ backgroundColor: tile.barColor }}
              />
            </button>
          ))}
        </div>
      </section>

      {catalogSource === 'mock' && (
        <Notice tone="info" title="Demo / Sample Catalogue">
          Showing labelled local demo listings while Firestore is empty. Admins can seed sample
          items from Account &amp; Dashboards. Unconfirmed fees and warranties remain [TBD].
        </Notice>
      )}

      {/* Featured products with interactive tabs + Grid / Split Spotlight switcher */}
      <section style={{ animationDelay: '180ms' }} className="mobix-stagger-in space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#0C1E28]/10 dark:border-white/14 pb-4">
          <div className="space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#456272] dark:text-[#A9C0CD]">
              Curated lineup
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-[#0C1E28] dark:text-[#F4F8FB]">
              Featured Phones
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filter Tabs */}
            <div
              role="tablist"
              aria-label="Filter featured lineup"
              className="inline-flex flex-wrap gap-1 rounded-xl border border-[#0C1E28]/12 dark:border-white/16 bg-white/55 dark:bg-[#0B1A24]/52 backdrop-blur-xl p-1"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'new', label: 'New' },
                  { id: 'refurbished', label: 'Refurbished' },
                  { id: 'under50k', label: 'Under ₹50k' },
                ] as const
              ).map((tab) => {
                const active = featuredTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setFeaturedTab(tab.id)}
                    className={`min-h-10 px-3.5 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer ${
                      active
                        ? 'bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] shadow-xs'
                        : 'text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-white hover:bg-white/45 dark:hover:bg-white/10'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Interactive Layout Switcher */}
            <div
              role="group"
              aria-label="Featured layout view"
              className="inline-flex rounded-xl border border-[#0C1E28]/12 dark:border-white/16 bg-white/55 dark:bg-[#0B1A24]/52 backdrop-blur-xl p-1"
            >
              <button
                type="button"
                onClick={() => setFeaturedLayout('grid')}
                aria-pressed={featuredLayout === 'grid'}
                aria-label="Grid layout"
                title="Studio grid layout"
                className={`min-h-10 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  featuredLayout === 'grid'
                    ? 'bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820]'
                    : 'text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-white hover:bg-white/45 dark:hover:bg-white/10'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setFeaturedLayout('split')}
                aria-pressed={featuredLayout === 'split'}
                aria-label="Split spotlight layout"
                title="Split spotlight layout"
                className={`min-h-10 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  featuredLayout === 'split'
                    ? 'bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820]'
                    : 'text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-white hover:bg-white/45 dark:hover:bg-white/10'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Split</span>
              </button>
            </div>

            <Button variant="secondary" onClick={onOpenBrowse} className="group">
              <span>View all</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Button>
          </div>
        </div>

        {featuredFiltered.length === 0 ? (
          <div className="rounded-2xl mobix-panel-specular p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
              No phones currently in this featured segment.
            </p>
            <Button variant="secondary" onClick={() => setFeaturedTab('all')}>
              Show all featured phones
            </Button>
          </div>
        ) : featuredLayout === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {featuredFiltered.map((phone) => (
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
          /* Asymmetric 12-column interactive Split Spotlight Layout */
          splitSpotlight && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div
                className="lg:col-span-5 lg:sticky lg:top-6 rounded-3xl border p-6 space-y-5 shadow-lg transition-colors duration-300"
                style={{
                  backgroundColor: resolveShowcaseTheme(splitSpotlight.color).bgA,
                  borderColor: resolveShowcaseTheme(splitSpotlight.color).isDark
                    ? 'rgba(255,255,255,0.16)'
                    : 'rgba(17,17,17,0.14)',
                  color: resolveShowcaseTheme(splitSpotlight.color).ink,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] px-2.5 py-1 rounded-md"
                    style={{
                      backgroundColor: resolveShowcaseTheme(splitSpotlight.color).chipBg,
                      color: resolveShowcaseTheme(splitSpotlight.color).chipInk,
                    }}
                  >
                    {splitSpotlight.brand} · Spotlight
                  </span>
                  <span className="font-mono text-xs font-bold tabular-nums opacity-85">
                    {splitSpotlight.ramGb}GB / {splitSpotlight.storageGb}GB
                  </span>
                </div>

                <div className="rounded-2xl overflow-hidden mobix-studio-pedestal p-2 border border-black/20">
                  <PhoneImage
                    src={
                      (
                        splitSpotlight.media.find((m) => m.isPrimary) ??
                        splitSpotlight.media[0]
                      )?.url
                    }
                    alt={splitSpotlight.title}
                    title={splitSpotlight.model}
                    className="rounded-xl"
                  />
                </div>

                <div className="space-y-2">
                  <h3 className="font-display text-2xl font-extrabold uppercase tracking-tight">
                    {splitSpotlight.model}
                  </h3>
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: resolveShowcaseTheme(splitSpotlight.color).sub }}
                  >
                    {splitSpotlight.color} · {CONDITION_LABELS[splitSpotlight.conditionGrade]} grade
                    · Seller: {splitSpotlight.seller.displayName}
                  </p>
                  <p className="font-mono text-2xl font-extrabold tabular-nums pt-1">
                    {formatMoney(splitSpotlight.price)}
                  </p>
                </div>

                <div className="rounded-xl bg-[#0F141A] border border-[#252F3A] p-3 text-[#F8FAFC]">
                  <BatteryReadout battery={splitSpotlight.battery} compact />
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onAddToCart ? onAddToCart(splitSpotlight) : onQuickView(splitSpotlight)
                    }
                    className="mobix-btn-sheen mobix-tactile flex-1 min-h-12 px-5 rounded-xl bg-[#F5B700] text-[#0D1217] text-xs font-bold uppercase tracking-wider hover:bg-[#FFCA28] cursor-pointer"
                  >
                    Add to cart
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDetails(splitSpotlight)}
                    className="min-h-12 px-5 rounded-xl border border-current/25 text-xs font-semibold hover:bg-black/20 transition-colors cursor-pointer"
                  >
                    Full details
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {featuredFiltered.map((phone) => {
                  const isFocused = phone.id === splitSpotlight.id;
                  const typeTone = resolveListingTypeTone(phone.listingType);
                  const swatchHex = resolvePhoneSwatchHex(phone.color);
                  return (
                    <button
                      key={phone.id}
                      type="button"
                      onClick={() => setSplitPhoneId(phone.id)}
                      className={`mobix-card-hover text-left rounded-2xl border p-4 cursor-pointer flex flex-col justify-between gap-3 ${
                        isFocused
                          ? 'bg-[#0C1E28] text-white dark:bg-[#163447] border-[#F5B700] shadow-lg'
                          : 'bg-white/75 dark:bg-[#0B1A24]/75 text-[#0C1E28] dark:text-[#F4F8FB] border-[#0C1E28]/12 dark:border-white/14 hover:border-[#C97D00] dark:hover:border-[#F5B700]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p
                            className={`font-mono text-[10px] uppercase tracking-wider ${
                              isFocused ? 'text-[#FDE68A]' : 'text-[#456272] dark:text-[#A9C0CD]'
                            }`}
                          >
                            {phone.brand}
                          </p>
                          <p className="font-bold text-sm truncate mt-0.5">{phone.model}</p>
                        </div>
                        <span
                          className="font-mono text-[10px] font-bold uppercase tracking-wider shrink-0"
                          style={{
                            color: isFocused || isDark ? typeTone.textColor : typeTone.lightTextColor,
                          }}
                        >
                          {typeTone.label}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className={`inline-flex items-center gap-1.5 min-w-0 truncate ${isFocused ? 'text-white/85' : 'text-[#456272] dark:text-[#A9C0CD]'}`}>
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-black/20 dark:ring-white/30"
                            style={{ backgroundColor: swatchHex }}
                          />
                          <span className="truncate">{phone.color}</span>
                        </span>
                        <span className={`font-mono font-extrabold tabular-nums shrink-0 ${isFocused ? 'text-white' : 'text-[#0C1E28] dark:text-[#F4F8FB]'}`}>
                          {formatMoney(phone.price)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )
        )}
      </section>

      {/* Hardware-tinted Brand Index */}
      <section className="mobix-defer-section space-y-5">
        <div className="space-y-1 border-b border-[#0C1E28]/10 dark:border-white/14 pb-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#456272] dark:text-[#A9C0CD]">
            Hardware index
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-[#0C1E28] dark:text-[#F4F8FB]">
            Shop by Brand
          </h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {BRANDS.map((brand) => {
            const tone = resolveBrandAccent(brand);
            const brandCount = phones.filter(
              (p) => p.brand.toLowerCase() === brand.toLowerCase()
            ).length;
            return (
              <button
                key={brand}
                type="button"
                onClick={() => onSelectBrand(brand)}
                style={{
                  backgroundColor: isDark ? tone.darkTint : tone.lightTint,
                  borderColor: isDark ? tone.darkBorder : tone.lightBorder,
                }}
                className="group mobix-card-hover relative overflow-hidden min-h-16 px-4 py-3.5 rounded-2xl border text-left cursor-pointer flex items-center justify-between gap-2 text-[#0C1E28] dark:text-[#F4F8FB]"
              >
                <div className="min-w-0">
                  <span className="block text-sm font-bold truncate">{brand}</span>
                  <span className="block font-mono text-[10px] uppercase tracking-wider mt-0.5 text-[#456272] dark:text-[#A9C0CD] tabular-nums">
                    {brandCount} {brandCount === 1 ? 'model' : 'models'}
                  </span>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                  style={{ color: isDark ? tone.accent : tone.lightAccent }}
                  aria-hidden="true"
                />
                <span
                  aria-hidden="true"
                  className="mobix-bar-reveal absolute bottom-0 inset-x-0 h-[2px]"
                  style={{ backgroundColor: isDark ? tone.accent : tone.lightAccent }}
                />
              </button>
            );
          })}
        </div>
      </section>

      {/* Asymmetric 2-Zone Architectural Workflow Section */}
      <section className="mobix-defer-section space-y-5">
        <div className="space-y-1 border-b border-[#0C1E28]/10 dark:border-white/14 pb-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#456272] dark:text-[#A9C0CD]">
            Architecture
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-[#0C1E28] dark:text-[#F4F8FB]">
            How Mobix Works
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 5 columns: Dual-Theme Frosted Manifesto Panel */}
          <div className="lg:col-span-5 mobix-panel-specular rounded-3xl p-7 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#C97D00] dark:text-[#F5B700]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Verified Hardware Standard
              </span>
              <h3 className="font-display text-2xl font-semibold tracking-tight leading-tight text-[#0C1E28] dark:text-[#F4F8FB]">
                Transparent specs before you pay a rupee.
              </h3>
              <p className="text-sm text-[#456272] dark:text-[#B9CDD8] leading-relaxed">
                Every Mobix phone pairs its battery health percentage with who verified it,
                honest cosmetic grading, and clear warranty disclosures.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenBrowse}
              className="group mobix-bento-card inline-flex items-center justify-between gap-3 w-full min-h-12 px-5 py-3 rounded-xl bg-[#F5B700] text-[#0D1217] text-xs font-bold uppercase tracking-wider hover:bg-[#FFCA28] cursor-pointer"
            >
              <span>Explore Verified Inventory</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </button>
          </div>

          {/* Right 7 columns: 3 Interactive Staggered Step Cards */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-4">
            {[
              {
                title: 'Buy with transparency',
                description:
                  'Compare up to 4 phones side by side across battery source, memory, storage, and seller verification.',
                Icon: ShieldCheck,
                action: onOpenBrowse,
                iconBg: 'rgba(34, 197, 94, 0.12)',
                iconBorder: 'rgba(74, 222, 128, 0.3)',
                iconColor: '#4ADE80',
                barColor: '#22C55E',
              },
              {
                title: 'Start selling (Demo)',
                description:
                  'Create a temporary seller profile without registration and publish DEMO listings instantly.',
                Icon: Tag,
                action: onOpenDemoSeller ?? onOpenSell,
                iconBg: 'rgba(245, 183, 0, 0.12)',
                iconBorder: 'rgba(245, 183, 0, 0.32)',
                iconColor: '#F5B700',
                barColor: '#F5B700',
              },
              {
                title: 'Exchange & upgrade',
                description:
                  'Submit your old device summary for inspection partner review and a clear trade-in offer.',
                Icon: ArrowLeftRight,
                action: onOpenExchange ?? onOpenBrowse,
                iconBg: 'rgba(59, 130, 246, 0.12)',
                iconBorder: 'rgba(96, 165, 250, 0.32)',
                iconColor: '#60A5FA',
                barColor: '#3B82F6',
              },
            ].map(({ title, description, Icon, action, iconBg, iconBorder, iconColor, barColor }) => (
              <button
                key={title}
                type="button"
                onClick={action}
                className="group mobix-card-hover relative overflow-hidden text-left rounded-2xl mobix-panel-specular p-5 flex items-center gap-4 cursor-pointer flex-1"
              >
                <div
                  className="inline-flex h-12 w-12 items-center justify-center rounded-xl border shrink-0 transition-transform duration-200 group-hover:scale-105 motion-reduce:transform-none"
                  style={{
                    backgroundColor: iconBg,
                    borderColor: iconBorder,
                    color: iconColor,
                  }}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB] group-hover:text-[#C97D00] dark:group-hover:text-[#F5B700] transition-colors">
                    {title}
                  </h3>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD] leading-relaxed">{description}</p>
                </div>
                <ArrowRight
                  className="h-4 w-4 text-[#456272] dark:text-[#A9C0CD] shrink-0 transition-transform duration-200 group-hover:translate-x-1.5 group-hover:text-[#C97D00] dark:group-hover:text-[#F5B700]"
                  aria-hidden="true"
                />
                <span
                  aria-hidden="true"
                  className="mobix-bar-reveal absolute bottom-0 inset-x-0 h-[2px]"
                  style={{ backgroundColor: barColor }}
                />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Dual-theme frosted announcement bar */}
      {banner && (
        <section
          aria-label="New arrivals and launches"
          className="mobix-defer-section mobix-bento-card mobix-panel-specular rounded-3xl p-6 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6"
          style={{
            background: isDark
              ? 'linear-gradient(115deg, rgba(245,183,0,0.14) 0%, rgba(11,26,36,0.62) 60%)'
              : 'linear-gradient(115deg, rgba(245,183,0,0.14) 0%, rgba(255,255,255,0.72) 60%)',
          }}
        >
          <div className="space-y-2 max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#C97D00] dark:text-[#F5B700]">
              Featured announcement · Demo banner
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#0C1E28] dark:text-[#F4F8FB]">
              {banner.title}
            </h2>
            <p className="text-sm text-[#456272] dark:text-[#B9CDD8]">{banner.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onOpenBrowse}
            className="mobix-btn-sheen mobix-tactile group shrink-0 inline-flex items-center justify-center gap-2 min-h-12 px-6 py-2.5 rounded-xl bg-[#F5B700] text-[#0D1217] text-xs font-bold uppercase tracking-wider hover:bg-[#FFCA28] cursor-pointer shadow-sm"
          >
            <span>Explore arrivals</span>
            <ArrowRight
              className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </button>
        </section>
      )}

      {/* Recently viewed */}
      {recentlyViewed.length > 0 && (
        <section className="mobix-defer-section space-y-5">
          <div className="space-y-1 border-b border-[#0C1E28]/10 dark:border-white/14 pb-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#456272] dark:text-[#A9C0CD]">
              History
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-[#0C1E28] dark:text-[#F4F8FB]">
              Recently Viewed
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {recentlyViewed.slice(0, 4).map((phone) => (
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
        </section>
      )}
      </div>
    </div>
  );
}

