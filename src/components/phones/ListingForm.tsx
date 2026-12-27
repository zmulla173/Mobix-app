import { ImagePlus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, Input, Notice } from '../ui/index.ts';
import { MARKETPLACE_BRANDS } from '../../data/demoCatalogSeed.ts';
import type {
  BatterySource,
  ConditionGrade,
  ListingStatus,
  ListingType,
  PhoneListing,
} from '../../types/domain.ts';

export interface ListingFormValues {
  id?: string;
  brand: string;
  model: string;
  variant: string;
  ramGb: number;
  storageGb: number;
  color: string;
  title: string;
  description: string;
  listingType: ListingType;
  conditionGrade: ConditionGrade;
  displaySpec: string;
  processor: string;
  cameraSpec: string;
  batteryCapacityMah: number;
  batteryHealthPct: string;
  batterySource: BatterySource;
  os: string;
  network: string;
  priceInr: string;
  originalPriceInr: string;
  stockQty: number;
  isNegotiable: boolean;
  sellerLocation: string;
  purchaseDate: string;
  accessories: string;
  deliveryMode: 'pickup' | 'delivery' | 'both';
  status: ListingStatus;
  images: Array<{ url: string; altText: string; isPrimary: boolean; localPreview?: boolean }>;
}

interface ListingFormProps {
  mode: 'business_seller' | 'individual_seller' | 'admin_demo' | 'demo_seller';
  initialValues?: Partial<ListingFormValues>;
  submitting?: boolean;
  submitLabel?: string;
  onUploadImage?: (file: File) => Promise<string>;
  onCancel?: () => void;
  onSubmit: (values: ListingFormValues) => Promise<void> | void;
}

const DEFAULT_STUDIO_IMAGES = [
  { label: 'Titanium Studio', url: '/src/assets/images/phone_flagship_titanium_1798011279019.jpg' },
  { label: 'Obsidian Studio', url: '/src/assets/images/phone_flagship_obsidian_1798011279318.jpg' },
  { label: 'Crimson Studio', url: '/src/assets/images/phone_pro_crimson_1798011278154.jpg' },
  { label: 'Silver Studio', url: '/src/assets/images/phone_minimal_silver_1798011278709.jpg' },
  { label: 'Graphite Studio', url: '/src/assets/images/phone_compact_graphite_1798011280854.jpg' },
];

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function buildInitialState(
  mode: ListingFormProps['mode'],
  initial?: Partial<ListingFormValues>
): ListingFormValues {
  const defaultBrand = initial?.brand || 'Apple';
  return {
    id: initial?.id,
    brand: defaultBrand,
    model: initial?.model || '',
    variant: initial?.variant || '',
    ramGb: initial?.ramGb ?? 8,
    storageGb: initial?.storageGb ?? 128,
    color: initial?.color || 'Obsidian',
    title: initial?.title || '',
    description: initial?.description || '',
    listingType: initial?.listingType || (mode === 'individual_seller' ? 'used' : 'new'),
    conditionGrade: initial?.conditionGrade || (mode === 'individual_seller' ? 'excellent' : 'mint'),
    displaySpec: initial?.displaySpec || '',
    processor: initial?.processor || '',
    cameraSpec: initial?.cameraSpec || '',
    batteryCapacityMah: initial?.batteryCapacityMah ?? 5000,
    batteryHealthPct: initial?.batteryHealthPct ?? '',
    batterySource:
      initial?.batterySource || (mode === 'individual_seller' ? 'seller_declared' : 'unverified'),
    os: initial?.os || 'Android',
    network: initial?.network || '5G Dual SIM',
    priceInr: initial?.priceInr || '',
    originalPriceInr: initial?.originalPriceInr || '',
    stockQty: mode === 'individual_seller' ? 1 : (initial?.stockQty ?? 1),
    isNegotiable: initial?.isNegotiable ?? mode === 'individual_seller',
    sellerLocation: initial?.sellerLocation || '',
    purchaseDate: initial?.purchaseDate || '',
    accessories: initial?.accessories || '',
    deliveryMode: initial?.deliveryMode || 'both',
    status: initial?.status || (mode === 'admin_demo' || mode === 'demo_seller' ? 'available' : 'pending_review'),
    images:
      initial?.images && initial.images.length > 0
        ? initial.images
        : [
            {
              url: DEFAULT_STUDIO_IMAGES[0].url,
              altText: `${defaultBrand} smartphone studio preview`,
              isPrimary: true,
            },
          ],
  };
}

export function listingToFormValues(phone: PhoneListing): ListingFormValues {
  return {
    id: phone.id,
    brand: phone.brand,
    model: phone.model,
    variant: phone.variant || `${phone.ramGb}GB / ${phone.storageGb}GB`,
    ramGb: phone.ramGb,
    storageGb: phone.storageGb,
    color: phone.color,
    title: phone.title,
    description: phone.description || '',
    listingType: phone.listingType,
    conditionGrade: phone.conditionGrade,
    displaySpec: phone.specs.Display || '',
    processor: phone.specs.Processor || '',
    cameraSpec: phone.specs.Camera || '',
    batteryCapacityMah: phone.batteryCapacityMah ?? 5000,
    batteryHealthPct: phone.battery.healthPct !== null ? String(phone.battery.healthPct) : '',
    batterySource: phone.battery.source,
    os: phone.specs.OS || 'Android',
    network: phone.specs.Network || '5G Dual SIM',
    priceInr: String(Math.round(phone.price.amountMinor / 100)),
    originalPriceInr: phone.originalPriceMinor ? String(Math.round(phone.originalPriceMinor / 100)) : '',
    stockQty: phone.stockQty,
    isNegotiable: Boolean(phone.isNegotiable),
    sellerLocation: phone.location || '',
    purchaseDate: phone.purchaseDate || '',
    accessories: phone.accessories || '',
    deliveryMode: phone.deliveryMode || 'both',
    status: phone.status,
    images:
      phone.media.length > 0
        ? phone.media.map((m) => ({ url: m.url, altText: m.altText, isPrimary: m.isPrimary }))
        : [{ url: DEFAULT_STUDIO_IMAGES[0].url, altText: phone.title, isPrimary: true }],
  };
}

/**
 * Reusable Add/Edit Smartphone Listing form shared by Professional Sellers,
 * Individual Sellers, Demo Sellers, and Admin Demo Listing Manager.
 * Validates image type/size safely (no raw base64 blobs stored in Firestore).
 */
export function ListingForm({
  mode,
  initialValues,
  submitting = false,
  submitLabel,
  onUploadImage,
  onCancel,
  onSubmit,
}: ListingFormProps) {
  const [form, setForm] = useState<ListingFormValues>(() => buildInitialState(mode, initialValues));
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [imageNotice, setImageNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const isIndividual = mode === 'individual_seller';
  const isAdminDemo = mode === 'admin_demo' || mode === 'demo_seller';

  const setField = <K extends keyof ListingFormValues>(key: K, value: ListingFormValues[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    if (
      !trimmed.startsWith('https://') &&
      !trimmed.startsWith('/src/assets/') &&
      !trimmed.startsWith('/api/v1/demo/uploads/')
    ) {
      setImageNotice('Enter an https:// image URL or choose a studio sample below.');
      return;
    }
    if (form.images.length >= 6) {
      setImageNotice('Maximum 6 images per listing.');
      return;
    }
    setImageNotice(null);
    setField('images', [
      ...form.images,
      { url: trimmed, altText: `${form.brand} ${form.model || 'smartphone'}`, isPrimary: form.images.length === 0 },
    ]);
    setImageUrlInput('');
  };

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;
    for (const file of files) {
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        setImageNotice(`Unsupported file type "${file.name}". Use JPG, PNG, or WebP.`);
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setImageNotice(`"${file.name}" exceeds 5 MB limit.`);
        return;
      }
    }

    if (onUploadImage) {
      setUploading(true);
      setImageNotice(null);
      try {
        const nextImgs = [...form.images];
        for (const file of files) {
          if (nextImgs.length >= 6) break;
          const uploadedUrl = await onUploadImage(file);
          nextImgs.push({
            url: uploadedUrl,
            altText: file.name,
            isPrimary: nextImgs.length === 0,
            localPreview: false,
          });
        }
        setField('images', nextImgs);
        setImageNotice('Product image uploaded and saved for this DEMO listing.');
      } catch (err) {
        setImageNotice(err instanceof Error ? err.message : 'Unable to upload image.');
      } finally {
        setUploading(false);
      }
      return;
    }

    const nextImgs = [...form.images];
    for (const file of files) {
      if (nextImgs.length >= 6) break;
      const previewUrl = URL.createObjectURL(file);
      nextImgs.push({
        url: previewUrl,
        altText: file.name,
        isPrimary: nextImgs.length === 0,
        localPreview: true,
      });
    }
    setField('images', nextImgs);
    setImageNotice(
      'Local preview added & validated (JPG/PNG/WebP ≤5MB). Note: persistent cloud image storage CDN requires Firebase Storage/S3 integration — pick a studio image or paste an https:// URL for live persistence.'
    );
  };

  const handleSetPrimary = (index: number) => {
    setField(
      'images',
      form.images.map((img, i) => ({ ...img, isPrimary: i === index }))
    );
  };

  const handleRemoveImage = (index: number) => {
    const next = form.images.filter((_, i) => i !== index);
    if (next.length > 0 && !next.some((img) => img.isPrimary)) {
      next[0] = { ...next[0], isPrimary: true };
    }
    setField('images', next);
  };

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};
    if (!form.brand.trim()) nextErrors.brand = 'Select or enter a brand.';
    if (form.model.trim().length < 2) nextErrors.model = 'Enter the smartphone model.';
    if (!form.color.trim()) nextErrors.color = 'Enter the color finish.';
    if (!form.sellerLocation.trim()) nextErrors.sellerLocation = 'Enter city / seller location.';
    const priceNum = Number(form.priceInr);
    if (!Number.isFinite(priceNum) || priceNum < 100 || priceNum > 10000000) {
      nextErrors.priceInr = 'Enter a valid selling price in INR (₹100 – ₹1,00,00,000).';
    }
    if (form.title.trim() && form.title.trim().length < 3) {
      nextErrors.title = 'Title must be at least 3 characters (or leave blank to auto-generate).';
    }
    if (form.originalPriceInr.trim()) {
      const origNum = Number(form.originalPriceInr);
      if (!Number.isFinite(origNum) || origNum < 0 || origNum > 10000000) {
        nextErrors.originalPriceInr = 'Enter a valid original price (₹0 – ₹1,00,00,000).';
      }
    }
    if (form.batteryHealthPct.trim()) {
      const pct = Number(form.batteryHealthPct);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        nextErrors.batteryHealthPct = 'Battery health must be between 0 and 100.';
      }
    }
    if (!isIndividual && (form.stockQty < 0 || form.stockQty > 10000)) {
      nextErrors.stockQty = 'Enter a stock quantity between 0 and 10,000.';
    }
    if (form.images.length === 0) {
      nextErrors.images = 'Add at least one product image.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleFormSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    const autoTitle =
      form.title.trim() || `${form.brand} ${form.model.trim()} (${form.ramGb}GB / ${form.storageGb}GB)`;
    const autoVariant = form.variant.trim() || `${form.ramGb}GB / ${form.storageGb}GB · ${form.color}`;
    await onSubmit({
      ...form,
      title: autoTitle,
      variant: autoVariant,
      stockQty: isIndividual ? 1 : form.stockQty,
    });
  };

  const selectClass =
    'min-h-12 rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#0C1E28]/25 dark:hover:border-white/28 focus:border-[#B47A00] dark:focus:border-[#F5B700]';

  return (
    <Card className="space-y-6">
      <div className="space-y-1">
        <h3 className="font-display text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB] tracking-tight">
          {mode === 'demo_seller'
            ? initialValues?.id
              ? 'Edit DEMO Smartphone Listing'
              : 'Add DEMO Smartphone'
            : isAdminDemo
              ? initialValues?.id
                ? 'Edit Demo Smartphone'
                : 'Add Demo Smartphone'
              : initialValues?.id
                ? 'Edit Smartphone Listing'
                : isIndividual
                  ? 'List Your Personal Phone'
                  : 'Add Smartphone to Inventory'}
        </h3>
        <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
          {mode === 'demo_seller'
            ? 'Published straight to the marketplace under your DEMO seller profile. No login required.'
            : isAdminDemo
              ? 'Stored separately inside the demoListings collection and clearly flagged DEMO.'
              : isIndividual
                ? 'Simple listing flow for personal smartphones. New listings go to moderation review.'
                : 'Full business listing editor. New listings enter moderation review before going live.'}
        </p>
      </div>

      <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-6">
        {/* Basic Information */}
        <section className="space-y-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#A36900] dark:text-[#F5B700]">
            1. Basic Information
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="lf-brand" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                Brand *
              </label>
              <select
                id="lf-brand"
                value={form.brand}
                onChange={(e) => setField('brand', e.target.value)}
                className={selectClass}
              >
                {MARKETPLACE_BRANDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
                <option value="Nothing">Nothing</option>
                <option value="Other">Other</option>
              </select>
              {errors.brand && <p className="text-xs font-medium text-[#A36900] dark:text-[#F5B700]">{errors.brand}</p>}
            </div>

            <Input
              label="Model *"
              placeholder="e.g. iPhone 15 Pro"
              value={form.model}
              error={errors.model}
              onChange={(e) => setField('model', e.target.value)}
            />

            <Input
              label="Variant"
              placeholder="e.g. 8GB / 256GB · Titanium"
              value={form.variant}
              onChange={(e) => setField('variant', e.target.value)}
            />

            <div className="flex flex-col gap-1.5">
              <label htmlFor="lf-ram" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                RAM (GB)
              </label>
              <select
                id="lf-ram"
                value={form.ramGb}
                onChange={(e) => setField('ramGb', Number(e.target.value))}
                className={selectClass}
              >
                {[4, 6, 8, 12, 16, 24].map((n) => (
                  <option key={n} value={n}>
                    {n} GB
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="lf-storage" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                Internal Storage (GB)
              </label>
              <select
                id="lf-storage"
                value={form.storageGb}
                onChange={(e) => setField('storageGb', Number(e.target.value))}
                className={selectClass}
              >
                {[64, 128, 256, 512, 1024].map((n) => (
                  <option key={n} value={n}>
                    {n >= 1024 ? '1 TB' : `${n} GB`}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Colour *"
              placeholder="e.g. Obsidian Black"
              value={form.color}
              error={errors.color}
              onChange={(e) => setField('color', e.target.value)}
            />
          </div>

          <Input
            label="Product Title (optional)"
            placeholder="Auto-generated if left blank"
            value={form.title}
            error={errors.title}
            onChange={(e) => setField('title', e.target.value)}
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="lf-desc" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
              Description
            </label>
            <textarea
              id="lf-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setField('description', e.target.value)}
              placeholder="Honest condition notes, usage duration, repairs if any..."
              className="w-full rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/75 dark:bg-[#08151E]/55 px-4 py-3 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#66808E] dark:placeholder:text-[#86A1B0] hover:border-[#0C1E28]/25 dark:hover:border-white/28 focus:border-[#B47A00] dark:focus:border-[#F5B700]"
            />
          </div>
        </section>

        {/* Condition */}
        <section className="space-y-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#A36900] dark:text-[#F5B700]">
            2. Condition &amp; Technical Specifications
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="lf-type" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                Category
              </label>
              <select
                id="lf-type"
                value={form.listingType}
                onChange={(e) => setField('listingType', e.target.value as ListingType)}
                className={selectClass}
              >
                <option value="new">New</option>
                <option value="used">Used</option>
                <option value="refurbished">Refurbished</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="lf-grade" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                Cosmetic Grade
              </label>
              <select
                id="lf-grade"
                value={form.conditionGrade}
                onChange={(e) => setField('conditionGrade', e.target.value as ConditionGrade)}
                className={selectClass}
              >
                <option value="mint">Mint</option>
                <option value="excellent">Excellent</option>
                <option value="good">Good</option>
                <option value="fair">Fair</option>
                <option value="ungraded">Ungraded</option>
              </select>
            </div>

            <Input
              label="Display"
              placeholder='e.g. 6.7" AMOLED 120Hz'
              value={form.displaySpec}
              onChange={(e) => setField('displaySpec', e.target.value)}
            />
            <Input
              label="Processor"
              placeholder="e.g. Snapdragon 8 Gen 3"
              value={form.processor}
              onChange={(e) => setField('processor', e.target.value)}
            />
            <Input
              label="Camera"
              placeholder="e.g. 50MP Triple Rear"
              value={form.cameraSpec}
              onChange={(e) => setField('cameraSpec', e.target.value)}
            />
            <Input
              label="Battery Capacity (mAh)"
              type="number"
              value={String(form.batteryCapacityMah)}
              onChange={(e) => setField('batteryCapacityMah', Number(e.target.value) || 4500)}
            />
            <Input
              label="Battery Health % (optional)"
              type="number"
              placeholder="Leave blank if unverified"
              value={form.batteryHealthPct}
              error={errors.batteryHealthPct}
              onChange={(e) => setField('batteryHealthPct', e.target.value)}
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="lf-os" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                Operating System
              </label>
              <select
                id="lf-os"
                value={form.os}
                onChange={(e) => setField('os', e.target.value)}
                className={selectClass}
              >
                <option value="Android">Android</option>
                <option value="iOS">iOS</option>
              </select>
            </div>
            <Input
              label="Network"
              placeholder="e.g. 5G Dual SIM"
              value={form.network}
              onChange={(e) => setField('network', e.target.value)}
            />
          </div>
        </section>

        {/* Pricing, Location & Status */}
        <section className="space-y-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#A36900] dark:text-[#F5B700]">
            3. Pricing, Location &amp; Availability
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Input
              label="Selling Price (INR) *"
              type="number"
              placeholder="e.g. 49999"
              value={form.priceInr}
              error={errors.priceInr}
              onChange={(e) => setField('priceInr', e.target.value)}
            />
            <Input
              label="Original Price (INR, optional)"
              type="number"
              placeholder="Only if verified MRP"
              value={form.originalPriceInr}
              error={errors.originalPriceInr}
              onChange={(e) => setField('originalPriceInr', e.target.value)}
            />
            {!isIndividual && (
              <Input
                label="Stock Quantity"
                type="number"
                value={String(form.stockQty)}
                error={errors.stockQty}
                onChange={(e) => setField('stockQty', Math.max(0, Number(e.target.value) || 0))}
              />
            )}
            <Input
              label="City / Location *"
              placeholder="e.g. Mumbai, Maharashtra"
              value={form.sellerLocation}
              error={errors.sellerLocation}
              onChange={(e) => setField('sellerLocation', e.target.value)}
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="lf-delivery" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                Handover Option
              </label>
              <select
                id="lf-delivery"
                value={form.deliveryMode}
                onChange={(e) =>
                  setField('deliveryMode', e.target.value as ListingFormValues['deliveryMode'])
                }
                className={selectClass}
              >
                <option value="both">Pickup &amp; Delivery</option>
                <option value="delivery">Delivery Only</option>
                <option value="pickup">Local Pickup Only</option>
              </select>
            </div>
            {isIndividual && (
              <>
                <Input
                  label="Purchase Date (optional)"
                  type="date"
                  value={form.purchaseDate}
                  onChange={(e) => setField('purchaseDate', e.target.value)}
                />
                <Input
                  label="Included Accessories"
                  placeholder="e.g. Original box, cable, bill"
                  value={form.accessories}
                  onChange={(e) => setField('accessories', e.target.value)}
                />
              </>
            )}
            {isAdminDemo ? (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="lf-status" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                  Demo Visibility
                </label>
                <select
                  id="lf-status"
                  value={form.status}
                  onChange={(e) => setField('status', e.target.value as ListingStatus)}
                  className={selectClass}
                >
                  <option value="available">Active (visible when DEMO_MODE on)</option>
                  <option value="archived">Inactive (hidden)</option>
                </select>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="lf-status" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                  Listing Status
                </label>
                <select
                  id="lf-status"
                  value={form.status}
                  onChange={(e) => setField('status', e.target.value as ListingStatus)}
                  className={selectClass}
                >
                  <option value="draft">Save as Draft</option>
                  <option value="pending_review">Submit for Approval</option>
                </select>
              </div>
            )}
          </div>
          <label className="flex items-center gap-2.5 text-sm text-[#1F3A47] dark:text-[#DCE8EF] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={form.isNegotiable}
              onChange={(e) => setField('isNegotiable', e.target.checked)}
              className="h-4 w-4 accent-[#0C1E28] dark:accent-[#F5B700]"
            />
            Price is negotiable
          </label>
        </section>

        {/* Images */}
        <section className="space-y-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#A36900] dark:text-[#F5B700]">
            4. Product Images (max 6)
          </h4>
          <div className="flex flex-wrap gap-2">
            {DEFAULT_STUDIO_IMAGES.map((sample) => (
              <button
                key={sample.url}
                type="button"
                onClick={() => {
                  if (form.images.length >= 6) return;
                  setField('images', [
                    ...form.images,
                    {
                      url: sample.url,
                      altText: `${form.brand} ${form.model || 'smartphone'} (${sample.label})`,
                      isPrimary: form.images.length === 0,
                    },
                  ]);
                }}
                className="min-h-10 px-3 rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/60 dark:bg-[#08151E]/50 text-xs font-medium text-[#1F3A47] dark:text-[#DCE8EF] hover:border-[#B47A00]/60 dark:hover:border-[#F5B700]/60 hover:bg-white/85 dark:hover:bg-white/10 cursor-pointer transition-colors"
              >
                + {sample.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={imageUrlInput}
              onChange={(e) => setImageUrlInput(e.target.value)}
              placeholder="Paste https:// image URL..."
              className="flex-1 min-h-11 rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#66808E] dark:placeholder:text-[#86A1B0] hover:border-[#0C1E28]/25 dark:hover:border-white/28 focus:border-[#B47A00] dark:focus:border-[#F5B700]"
            />
            <Button type="button" variant="secondary" onClick={handleAddImageUrl}>
              Add URL
            </Button>
            <label className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/60 dark:bg-[#08151E]/50 text-xs font-semibold text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#B47A00]/60 dark:hover:border-[#F5B700]/60 hover:bg-white/85 dark:hover:bg-white/10 cursor-pointer transition-colors">
              <ImagePlus className="h-4 w-4 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
              <span>{uploading ? 'Uploading...' : 'Upload'}</span>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                multiple
                disabled={uploading}
                onChange={(e) => void handleFileSelect(e)}
                className="sr-only"
              />
            </label>
          </div>

          {imageNotice && <Notice tone="info" title="Image validation">{imageNotice}</Notice>}
          {errors.images && <p className="text-xs font-medium text-rose-600 dark:text-[#F87171]">{errors.images}</p>}

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {form.images.map((img, idx) => (
              <div
                key={`${img.url}-${idx}`}
                className={`rounded-xl border p-1.5 bg-white/60 dark:bg-[#08151E]/55 space-y-1.5 ${
                  img.isPrimary ? 'border-[#B47A00] dark:border-[#F5B700] ring-1 ring-[#B47A00]/50 dark:ring-[#F5B700]/60' : 'border-[#0C1E28]/12 dark:border-white/14'
                }`}
              >
                <div className="aspect-square rounded-lg overflow-hidden bg-[#0C1E28]/5 dark:bg-[#08151E]">
                  <img src={img.url} alt={img.altText} className="w-full h-full object-cover" />
                </div>
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => handleSetPrimary(idx)}
                    aria-label="Set as primary image"
                    className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-1 rounded-md cursor-pointer ${
                      img.isPrimary
                        ? 'bg-[#0C1E28] text-white dark:bg-[#F5B700] dark:text-[#0B1820]'
                        : 'text-[#456272] dark:text-[#A9C0CD] hover:bg-[#0C1E28]/10 dark:hover:bg-white/10 hover:text-[#0C1E28] dark:hover:text-[#F4F8FB]'
                    }`}
                  >
                    <Star className="h-3 w-3" aria-hidden="true" />
                    <span>{img.isPrimary ? 'Main' : 'Set'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(idx)}
                    aria-label="Remove image"
                    className="p-1 rounded-md text-[#456272] dark:text-[#A9C0CD] hover:text-rose-600 dark:hover:text-[#F87171] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap gap-3 pt-4 border-t border-[#0C1E28]/12 dark:border-white/12">
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting
              ? 'Saving...'
              : submitLabel || (initialValues?.id ? 'Save changes' : isAdminDemo ? 'Save demo listing' : 'Submit listing')}
          </Button>
          {onCancel && (
            <Button type="button" variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}
