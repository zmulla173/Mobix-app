import { ArrowLeft, Check, Flag, MapPin, MessageSquare, Share2, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFirebase } from '../../components/auth/FirebaseProvider.tsx';
import { BatteryReadout } from '../../components/phones/BatteryReadout.tsx';
import { ConditionGuide } from '../../components/phones/ConditionGuide.tsx';
import { PhoneImage } from '../../components/phones/PhoneImage.tsx';
import { Button, Drawer, EmptyState, Notice, SectionHeader } from '../../components/ui/index.ts';
import { validateIndianPinCode } from '../../config/checkoutValidation.ts';
import { resolveListingTypeTone, resolvePhoneSwatchHex, resolveShowcaseTheme } from '../../config/colorSwatch.ts';
import { POLICIES_TBD } from '../../config/policies.ts';
import { formatMoney } from '../../config/regions.ts';
import { buildProductJsonLd, SEO_DEFAULTS } from '../../config/seo.ts';
import { CONDITION_LABELS } from '../../data/mockCatalog.ts';
import { useTheme } from '../../hooks/useTheme.tsx';
import { createEnquiryThread, submitReport } from '../../services/marketplaceService.ts';
import type { PhoneListing } from '../../types/domain.ts';

interface ProductDetailPageProps {
  phone: PhoneListing;
  isWishlisted: boolean;
  isCompared: boolean;
  onBack: () => void;
  onToggleWishlist: (phone: PhoneListing) => void;
  onToggleCompare: (phone: PhoneListing) => void;
  onAddToCart: (phone: PhoneListing) => void;
  onNotify?: (message: string) => void;
}

export function ProductDetailPage({
  phone,
  isWishlisted,
  isCompared,
  onBack,
  onToggleWishlist,
  onToggleCompare,
  onAddToCart,
  onNotify,
}: ProductDetailPageProps) {
  const { user } = useFirebase();
  const { isDark } = useTheme();
  const [guideOpen, setGuideOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinResult, setPinResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [enquiryText, setEnquiryText] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Interactive EMI & Preliminary Exchange Estimator state
  const [emiTenure, setEmiTenure] = useState<3 | 6 | 9 | 12 | 24>(12);
  const [exchangeTierMinor, setExchangeTierMinor] = useState<number>(0);

  const netEstimatedMinor = Math.max(0, phone.price.amountMinor - exchangeTierMinor);
  const estimatedMonthlyMinor = Math.round(netEstimatedMinor / emiTenure);

  const primaryMedia = phone.media.find((item) => item.isPrimary) ?? phone.media[0];
  const [selectedMediaIdx, setSelectedMediaIdx] = useState(0);
  const activeMedia = phone.media[selectedMediaIdx] ?? primaryMedia;
  const swatchHex = resolvePhoneSwatchHex(phone.color);
  const stageTheme = resolveShowcaseTheme(phone.color);
  const listingTone = resolveListingTypeTone(phone.listingType);

  useEffect(() => {
    setSelectedMediaIdx(0);
  }, [phone.id]);

  const handleSendEnquiry = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) {
      onNotify?.('Sign in with Google first to message the seller.');
      return;
    }
    if (enquiryText.trim().length < 3) return;
    setActionBusy(true);
    try {
      await createEnquiryThread({
        phone,
        buyerName: user.displayName || user.email || 'Buyer',
        messageText: enquiryText.trim(),
      });
      setEnquiryText('');
      setEnquiryOpen(false);
      onNotify?.('Enquiry sent to seller. View replies in Profile & Roles.');
    } catch (error) {
      onNotify?.(error instanceof Error ? error.message : 'Unable to send enquiry.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleReportSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) {
      onNotify?.('Sign in with Google first to report a listing.');
      return;
    }
    if (reportReason.trim().length < 5) return;
    setActionBusy(true);
    try {
      await submitReport({
        targetType: 'listing',
        targetId: phone.id,
        targetLabel: phone.title,
        reason: reportReason.trim(),
      });
      setReportReason('');
      setReportOpen(false);
      onNotify?.('Report submitted for Admin review.');
    } catch (error) {
      onNotify?.(error instanceof Error ? error.message : 'Unable to submit report.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCheckPin = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = pinInput.trim();
    if (!validateIndianPinCode(cleaned)) {
      setPinResult({ valid: false, message: 'Enter a valid 6-digit Indian PIN code.' });
      return;
    }
    setPinResult({
      valid: true,
      message: `PIN ${cleaned} format looks valid. Exact courier serviceability and delivery fees are [TBD].`,
    });
  };

  const handleCopyLink = async () => {
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/phones/${phone.slug}`
        : `https://mobix.example.in/phones/${phone.slug}`;
    try {
      await navigator.clipboard?.writeText(shareUrl);
    } catch {
      // Clipboard API may be unavailable in restricted frames.
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${phone.title} | Mobix`;

    const scriptId = 'mobix-product-jsonld';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    const origin = typeof window !== 'undefined' ? window.location.origin : SEO_DEFAULTS.defaultBaseUrl;
    script.textContent = JSON.stringify(buildProductJsonLd(phone, origin));

    return () => {
      document.title = previousTitle;
      const existing = document.getElementById(scriptId);
      if (existing) existing.remove();
    };
  }, [phone]);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to listings"
          className="inline-flex items-center gap-2.5 min-h-12 px-4 rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/62 dark:bg-[#0B1A24]/56 backdrop-blur-xl text-sm font-medium text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#C97D00] dark:hover:border-[#F5B700] transition-colors duration-150 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back</span>
        </button>
        <div className="flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-wider text-[#456272] dark:text-[#A9C0CD]">
          <span
            className="font-bold"
            style={{ color: isDark ? listingTone.textColor : listingTone.lightTextColor }}
          >
            {listingTone.label}
          </span>
          <span aria-hidden="true" className="opacity-50">·</span>
          <span>{phone.brand}</span>
          <span aria-hidden="true" className="opacity-50">·</span>
          <span className={phone.isMockData || phone.isDemo ? 'text-[#C97D00] dark:text-[#F5B700] font-bold' : 'text-[#059669] dark:text-[#4ADE80] font-bold'}>
            {phone.isMockData || phone.isDemo ? 'DEMO Listing' : 'Live Listing'}
          </span>
        </div>
      </div>

      {/* Editorial 2-column sticky studio gallery + purchase specification column */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        <div className="lg:col-span-6 lg:sticky lg:top-8 rounded-3xl mobix-panel-specular shadow-2xl overflow-hidden">
          <div
            className="px-5 py-3.5 flex items-center justify-between gap-3 border-b border-black/15"
            style={{
              background: `linear-gradient(110deg, ${stageTheme.bgA} 0%, ${stageTheme.bgB} 100%)`,
              color: stageTheme.ink,
            }}
          >
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em]">
              {stageTheme.label}
            </span>
            <div className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-3 w-3 rounded-full ring-1 ring-white/50"
                style={{ backgroundColor: swatchHex }}
              />
              <span className="text-xs font-semibold">{phone.color}</span>
            </div>
          </div>

          <div className="p-4 sm:p-6 space-y-5 mobix-studio-pedestal">
            <div className="rounded-2xl overflow-hidden bg-white/60 dark:bg-[#091720]/60 border border-[#0C1E28]/10 dark:border-white/14">
              <PhoneImage
                src={activeMedia?.url}
                alt={activeMedia?.altText ?? phone.title}
                title={phone.title}
              />
            </div>

            {phone.media.length > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {phone.media.map((media, idx) => (
                  <button
                    key={media.id || `${media.url}-${idx}`}
                    type="button"
                    onClick={() => setSelectedMediaIdx(idx)}
                    aria-label={`View image ${idx + 1} for ${phone.model}`}
                    className={`h-14 w-14 rounded-xl overflow-hidden border transition-colors duration-150 cursor-pointer ${
                      idx === selectedMediaIdx
                        ? 'border-[#F5B700] ring-2 ring-[#F5B700]/40 bg-white dark:bg-[#142D3B]'
                        : 'border-[#0C1E28]/14 dark:border-white/16 hover:border-[#C97D00] dark:hover:border-white/40 bg-white/55 dark:bg-white/6'
                    }`}
                  >
                    <img
                      src={media.url}
                      alt={media.altText || phone.title}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-6">
          <div className="grid grid-cols-2 rounded-2xl mobix-panel-specular overflow-hidden">
            <div className="p-4 border-r border-[#0C1E28]/10 dark:border-white/12 space-y-0.5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#456272] dark:text-[#A9C0CD]">
                Type / Condition
              </p>
              <p className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                {phone.listingType[0].toUpperCase() + phone.listingType.slice(1)} ·{' '}
                {CONDITION_LABELS[phone.conditionGrade]}
              </p>
            </div>
            <div className="p-4 space-y-0.5 bg-white/30 dark:bg-white/4">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#456272] dark:text-[#A9C0CD]">
                Memory &amp; Storage
              </p>
              <p className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                {phone.ramGb}GB / {phone.storageGb}GB
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold uppercase tracking-tight leading-tight text-[#0C1E28] dark:text-[#F4F8FB]">
              {phone.title}
            </h1>
            <p className="text-sm text-[#456272] dark:text-[#A9C0CD] leading-relaxed">
              Verified seller:{' '}
              <span className="text-[#0C1E28] dark:text-[#F4F8FB] font-semibold">{phone.seller.displayName}</span>
              {phone.seller.isVerified && (
                <ShieldCheck className="inline h-4 w-4 ml-1 text-[#059669] dark:text-[#4ADE80] align-text-bottom" aria-hidden="true" />
              )}{' '}
              · Warranty: <span className="text-[#0C1E28] dark:text-[#F4F8FB]">{phone.warranty.summary}</span>.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#456272] dark:text-[#A9C0CD]">
              <span className="tabular-nums">Stock: {phone.stockQty}</span>
              {phone.location && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{phone.location}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="font-semibold text-[#C97D00] dark:text-[#F5B700] hover:underline underline-offset-4 cursor-pointer"
              >
                Open condition guide
              </button>
            </div>
            <p className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB] pt-1">
              {formatMoney(phone.price)}
            </p>
          </div>

          {/* Interactive Preliminary Exchange & EMI Estimator Glass Card */}
          <div className="rounded-2xl mobix-panel-specular p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#C97D00] dark:text-[#F5B700]">
                  Interactive Estimator
                </p>
                <h2 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                  Monthly Plan &amp; Trade-In Preview
                </h2>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#456272] dark:text-[#A9C0CD]">
                Preliminary
              </span>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#456272] dark:text-[#A9C0CD]">
                Optional old phone credit (verified at inspection)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {[
                  { label: 'No trade-in', amount: 0 },
                  { label: '−₹8,000', amount: 800000 },
                  { label: '−₹18,000', amount: 1800000 },
                  { label: '−₹30,000', amount: 3000000 },
                ].map((tier) => (
                  <button
                    key={tier.label}
                    type="button"
                    aria-pressed={exchangeTierMinor === tier.amount}
                    onClick={() => setExchangeTierMinor(tier.amount)}
                    className={`min-h-10 px-2 rounded-xl border text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                      exchangeTierMinor === tier.amount
                        ? 'bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] border-transparent'
                        : 'bg-white/55 dark:bg-white/6 text-[#264251] dark:text-[#C5D8E3] border-[#0C1E28]/12 dark:border-white/14 hover:border-[#C97D00] dark:hover:border-[#F5B700]'
                    }`}
                  >
                    {tier.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#456272] dark:text-[#A9C0CD]">
                Tenure (months · indicative 0% split)
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {([3, 6, 9, 12, 24] as const).map((mo) => (
                  <button
                    key={mo}
                    type="button"
                    aria-pressed={emiTenure === mo}
                    onClick={() => setEmiTenure(mo)}
                    className={`min-h-9 rounded-lg border text-xs font-mono font-bold tabular-nums cursor-pointer transition-colors ${
                      emiTenure === mo
                        ? 'bg-[#F5B700] text-[#0B1820] border-[#F5B700]'
                        : 'bg-white/55 dark:bg-white/6 text-[#264251] dark:text-[#C5D8E3] border-[#0C1E28]/12 dark:border-white/14 hover:border-[#F5B700]'
                    }`}
                  >
                    {mo}m
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-2 pt-2 border-t border-[#0C1E28]/10 dark:border-white/12">
              <div>
                <p className="text-[11px] text-[#456272] dark:text-[#A9C0CD]">Estimated monthly</p>
                <p className="font-mono text-xl font-extrabold text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                  {formatMoney({ amountMinor: estimatedMonthlyMinor, currency: phone.price.currency })}
                  <span className="text-xs font-medium text-[#456272] dark:text-[#A9C0CD]">/mo</span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#456272] dark:text-[#A9C0CD]">Est. net payable</p>
                <p className="font-mono text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                  {formatMoney({ amountMinor: netEstimatedMinor, currency: phone.price.currency })}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-[#456272] dark:text-[#A9C0CD]">
              Preliminary estimate only. Final trade-in value and EMI interest depend on physical
              inspection and payment partner terms [TBD].
            </p>
          </div>

          <BatteryReadout battery={phone.battery} />

          <div className="space-y-3">
            <Button
              variant="primary"
              fullWidth
              onClick={() => onAddToCart(phone)}
              className="min-h-14 text-sm sm:text-base font-bold uppercase tracking-wider rounded-2xl"
            >
              Add to Cart
            </Button>

            <div className="grid grid-cols-2 gap-3">
              <Button variant="secondary" onClick={() => onToggleWishlist(phone)}>
                {isWishlisted ? 'Saved in wishlist' : 'Save to wishlist'}
              </Button>
              <Button variant="secondary" onClick={() => onToggleCompare(phone)}>
                {isCompared ? 'In compare' : 'Add to compare'}
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="secondary"
                onClick={() => {
                  setEnquiryOpen((v) => !v);
                  setReportOpen(false);
                }}
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                <span>Message seller</span>
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setReportOpen((v) => !v);
                  setEnquiryOpen(false);
                }}
              >
                <Flag className="h-4 w-4" aria-hidden="true" />
                <span>Report listing</span>
              </Button>
            </div>

            {enquiryOpen && (
              <form
                onSubmit={(e) => void handleSendEnquiry(e)}
                className="rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/60 dark:bg-white/6 backdrop-blur-lg p-4 space-y-3"
              >
                <label htmlFor="pdp-enquiry" className="text-xs font-semibold text-[#0C1E28] dark:text-[#F4F8FB] block">
                  Ask {phone.seller.displayName} about this device
                </label>
                <textarea
                  id="pdp-enquiry"
                  rows={2}
                  value={enquiryText}
                  onChange={(e) => setEnquiryText(e.target.value)}
                  placeholder="Is the original bill/box included? Is pickup available?"
                  className="w-full rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/75 dark:bg-[#08151E]/60 px-3 py-2 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#5B7888] dark:placeholder:text-[#8FB0C2]"
                />
                <Button type="submit" variant="primary" disabled={actionBusy || enquiryText.trim().length < 3}>
                  {actionBusy ? 'Sending...' : 'Send enquiry'}
                </Button>
              </form>
            )}

            {reportOpen && (
              <form
                onSubmit={(e) => void handleReportSubmit(e)}
                className="rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/60 dark:bg-white/6 backdrop-blur-lg p-4 space-y-3"
              >
                <label htmlFor="pdp-report" className="text-xs font-semibold text-[#0C1E28] dark:text-[#F4F8FB] block">
                  Report an issue with this listing
                </label>
                <textarea
                  id="pdp-report"
                  rows={2}
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Describe inaccurate details, pricing issue, or policy concern..."
                  className="w-full rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/75 dark:bg-[#08151E]/60 px-3 py-2 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#5B7888] dark:placeholder:text-[#8FB0C2]"
                />
                <Button type="submit" variant="danger" disabled={actionBusy || reportReason.trim().length < 5}>
                  {actionBusy ? 'Submitting...' : 'Submit report'}
                </Button>
              </form>
            )}

            <Button variant="ghost" fullWidth onClick={() => void handleCopyLink()}>
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#059669] dark:text-[#4ADE80]" aria-hidden="true" />
                  <span>Listing link copied</span>
                </>
              ) : (
                <>
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  <span>Copy listing link</span>
                </>
              )}
            </Button>
          </div>

          <form onSubmit={handleCheckPin} className="space-y-2 border-t border-[#0C1E28]/10 dark:border-white/14 pt-5">
            <label
              htmlFor="pdp-pin-input"
              className="text-xs font-semibold text-[#0C1E28] dark:text-[#F4F8FB] flex items-center gap-1.5"
            >
              <MapPin className="h-3.5 w-3.5 text-[#C97D00] dark:text-[#F5B700]" aria-hidden="true" />
              <span>Check delivery PIN code (India)</span>
            </label>
            <div className="flex gap-2">
              <input
                id="pdp-pin-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value.replace(/\D/g, ''));
                  setPinResult(null);
                }}
                placeholder="e.g. 400001"
                className="flex-1 min-h-12 rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/70 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#5B7888] dark:placeholder:text-[#8FB0C2] font-mono hover:border-[#0C1E28]/28 dark:hover:border-white/30 focus:border-[#C97D00] dark:focus:border-[#F5B700] transition-colors duration-150"
              />
              <Button type="submit" variant="secondary">
                Check
              </Button>
            </div>
            {pinResult && (
              <p
                role="status"
                className={`text-xs font-medium ${pinResult.valid ? 'text-[#264251] dark:text-[#D7E6EE]' : 'text-[#DC2626] dark:text-[#F87171]'}`}
              >
                {pinResult.message}
              </p>
            )}
          </form>

          <Notice tone="warning" title="Reservation & checkout policies">
            {POLICIES_TBD.reservationAmountMinor.label}. {POLICIES_TBD.returnWindowHours.label}.
          </Notice>
        </div>
      </div>

      {/* Specifications Table */}
      <section className="space-y-4">
        <SectionHeader title="Specifications" />
        <div className="mobix-panel-specular rounded-2xl overflow-hidden shadow-lg">
          <table className="w-full text-sm text-left">
            <tbody className="divide-y divide-[#0C1E28]/10 dark:divide-white/12">
              <tr className="hover:bg-white/40 dark:hover:bg-white/6 transition-colors">
                <th className="px-5 py-3.5 font-medium text-[#456272] dark:text-[#A9C0CD] w-44">Memory</th>
                <td className="px-5 py-3.5 text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                  {phone.ramGb}GB RAM / {phone.storageGb}GB storage
                </td>
              </tr>
              <tr className="bg-white/25 dark:bg-white/3 hover:bg-white/45 dark:hover:bg-white/8 transition-colors">
                <th className="px-5 py-3.5 font-medium text-[#456272] dark:text-[#A9C0CD]">Color</th>
                <td className="px-5 py-3.5 text-[#0C1E28] dark:text-[#F4F8FB]">{phone.color}</td>
              </tr>
              {Object.entries(phone.specs).map(([label, value], index) => (
                <tr
                  key={label}
                  className={`${index % 2 === 0 ? '' : 'bg-white/25 dark:bg-white/3'} hover:bg-white/45 dark:hover:bg-white/8 transition-colors`}
                >
                  <th className="px-5 py-3.5 font-medium text-[#456272] dark:text-[#A9C0CD]">{label}</th>
                  <td className="px-5 py-3.5 text-[#0C1E28] dark:text-[#F4F8FB]">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <SectionHeader
          title="Verified Buyer Reviews"
          description="Only real post-delivery buyer reviews will appear here."
        />
        <EmptyState
          title="No reviews yet"
          description="Mobix never displays fabricated ratings or sample testimonials. Only verified post-delivery buyer reviews appear here."
        />
      </section>

      <Drawer
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="Condition Guide"
        side="right"
        tone="dark"
      >
        <ConditionGuide />
      </Drawer>
    </div>
  );
}
