import { useState } from 'react';
import { Button, Card, EmptyState, Input, Notice, SectionHeader } from '../../components/ui/index.ts';
import { validateSellRequest } from '../../config/checkoutValidation.ts';
import { POLICIES_TBD } from '../../config/policies.ts';
import { formatMoney } from '../../config/regions.ts';
import { BATTERY_SOURCE_LABELS, BRANDS } from '../../data/mockCatalog.ts';
import type { BatterySource, SellRequest } from '../../types/domain.ts';

interface SellPhonePageProps {
  sellRequests: readonly SellRequest[];
  onSubmitSellRequest: (req: SellRequest) => void;
}

export function SellPhonePage({ sellRequests, onSubmitSellRequest }: SellPhonePageProps) {
  const [brand, setBrand] = useState<string>(BRANDS[0]);
  const [model, setModel] = useState('');
  const [ramGb, setRamGb] = useState('8');
  const [storageGb, setStorageGb] = useState('128');
  const [batteryPct, setBatteryPct] = useState('');
  const [batterySource, setBatterySource] = useState<BatterySource>('seller_declared');
  const [conditionNotes, setConditionNotes] = useState('');
  const [expectedPrice, setExpectedPrice] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submittedNotice, setSubmittedNotice] = useState(false);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const numericRam = Number(ramGb);
    const numericStorage = Number(storageGb);
    const numericPrice = Number(expectedPrice);

    const validation = validateSellRequest({
      brand,
      model,
      ramGb: numericRam,
      storageGb: numericStorage,
      expectedPriceInr: numericPrice,
    });
    setErrors(validation.errors);
    if (!validation.valid) return;

    const parsedBattery = batteryPct.trim() ? Number(batteryPct) : null;
    const clampedBattery =
      parsedBattery !== null && Number.isFinite(parsedBattery)
        ? Math.min(100, Math.max(0, Math.round(parsedBattery)))
        : null;

    const req: SellRequest = {
      id: `sell_${Date.now()}`,
      sellerId: 'demo_seller',
      brand: brand.trim(),
      model: model.trim(),
      ramGb: numericRam,
      storageGb: numericStorage,
      conditionNotes: conditionNotes.trim() || 'No extra notes provided.',
      battery: {
        healthPct: clampedBattery,
        source: clampedBattery === null ? 'unverified' : batterySource,
        verifiedAt: null,
      },
      expectedPrice: { amountMinor: Math.round(numericPrice * 100), currency: 'INR' },
      estimatedPrice: null,
      photoUrls: [],
      status: 'submitted',
      moderatorNote: null,
      createdPhoneId: null,
      createdAt: new Date().toISOString(),
    };

    onSubmitSellRequest(req);
    setModel('');
    setExpectedPrice('');
    setBatteryPct('');
    setConditionNotes('');
    setSubmittedNotice(true);
  };

  const selectClass =
    'min-h-12 rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#0C1E28]/25 dark:hover:border-white/28 focus:border-[#B47A00] dark:focus:border-[#F5B700]';

  return (
    <div className="space-y-8">
      <SectionHeader
        as="h1"
        title="Sell a Phone"
        description="Submit your phone details for moderation review. Pricing formula and payout terms remain [TBD]."
      />

      <Notice tone="warning" title="Price estimate & verification [TBD]">
        {POLICIES_TBD.sellPriceEstimateFormula.label}. {POLICIES_TBD.sellVerificationRules.label}.
      </Notice>

      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-8 items-start">
        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Device submission form</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sell-brand" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                  Brand
                </label>
                <select
                  id="sell-brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className={selectClass}
                >
                  {BRANDS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                  <option value="Other">Other</option>
                </select>
              </div>
              <Input
                label="Model"
                placeholder="e.g. iPhone 14 Pro"
                value={model}
                error={errors.model}
                onChange={(e) => setModel(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="RAM (GB)"
                type="number"
                value={ramGb}
                error={errors.ramGb}
                onChange={(e) => setRamGb(e.target.value)}
              />
              <Input
                label="Storage (GB)"
                type="number"
                value={storageGb}
                error={errors.storageGb}
                onChange={(e) => setStorageGb(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Battery health % (optional)"
                type="number"
                min={0}
                max={100}
                placeholder="Leave blank if unknown"
                value={batteryPct}
                onChange={(e) => setBatteryPct(e.target.value)}
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sell-battery-source" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                  Battery health source
                </label>
                <select
                  id="sell-battery-source"
                  value={batterySource}
                  onChange={(e) => setBatterySource(e.target.value as BatterySource)}
                  className={selectClass}
                >
                  {(Object.keys(BATTERY_SOURCE_LABELS) as BatterySource[]).map((key) => (
                    <option key={key} value={key}>
                      {BATTERY_SOURCE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <Input
              label="Expected price (INR)"
              type="number"
              placeholder="e.g. 32000"
              value={expectedPrice}
              error={errors.expectedPriceInr}
              onChange={(e) => setExpectedPrice(e.target.value)}
            />

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sell-notes" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                Condition notes
              </label>
              <textarea
                id="sell-notes"
                rows={3}
                value={conditionNotes}
                onChange={(e) => setConditionNotes(e.target.value)}
                placeholder="Note scratches, repairs, box, or charger status."
                className="rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/75 dark:bg-[#08151E]/55 px-4 py-3 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#66808E] dark:placeholder:text-[#86A1B0] hover:border-[#0C1E28]/25 dark:hover:border-white/28 focus:border-[#B47A00] dark:focus:border-[#F5B700]"
              />
            </div>

            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
              Price estimate: [TBD — awaiting valuation rule].
            </p>

            <Button type="submit" variant="primary" fullWidth>
              Submit phone for review
            </Button>

            {submittedNotice && (
              <Notice tone="success" title="Submission queued for moderation">
                Your preview listing now appears in the Moderator / Admin review queue under
                Account.
              </Notice>
            )}
          </form>
        </Card>

        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Your submissions</h2>
          {sellRequests.length === 0 ? (
            <EmptyState
              title="No sell requests yet"
              description="Submit a device using the form to preview the moderation workflow."
            />
          ) : (
            <div className="space-y-3">
              {sellRequests.map((req) => (
                <Card key={req.id} className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                      {req.brand} {req.model}
                    </p>
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#A36900] dark:text-[#F5B700]">
                      {req.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD] tabular-nums">
                    {req.ramGb}GB / {req.storageGb}GB · Expected {formatMoney(req.expectedPrice)} ·
                    Estimate [TBD]
                  </p>
                  {req.moderatorNote && (
                    <p className="text-xs text-[#314E5E] dark:text-[#C8DCE6]">Moderator note: {req.moderatorNote}</p>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
