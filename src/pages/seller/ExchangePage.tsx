import { useState } from 'react';
import { Button, Card, EmptyState, Input, Notice, SectionHeader } from '../../components/ui/index.ts';
import { validateExchangeRequest } from '../../config/checkoutValidation.ts';
import { POLICIES_TBD } from '../../config/policies.ts';
import type { ExchangeRequest, PhoneListing } from '../../types/domain.ts';

interface ExchangePageProps {
  phones: readonly PhoneListing[];
  exchanges: readonly ExchangeRequest[];
  onSubmitExchange: (req: ExchangeRequest) => void;
}

const FLOW_STAGES = [
  { step: '1. Estimate', detail: 'Indicative trade-in quote [TBD formula]' },
  { step: '2. Inspection', detail: 'Device check by inspection partner [TBD checklist]' },
  { step: '3. Final offer', detail: 'Accept or decline final adjusted offer' },
];

export function ExchangePage({
  phones,
  exchanges,
  onSubmitExchange,
}: ExchangePageProps) {
  const [oldBrand, setOldBrand] = useState('');
  const [oldModel, setOldModel] = useState('');
  const [storageGb, setStorageGb] = useState('128');
  const [turnsOn, setTurnsOn] = useState(true);
  const [targetPhoneId, setTargetPhoneId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const numericStorage = Number(storageGb);
    const validation = validateExchangeRequest({
      oldBrand,
      oldModel,
      storageGb: numericStorage,
      turnsOn,
    });
    setErrors(validation.errors);
    if (!validation.valid) return;

    const req: ExchangeRequest = {
      id: `exch_${Date.now()}`,
      userId: 'demo_buyer',
      targetPhoneId: targetPhoneId || null,
      oldDeviceSummary: `${oldBrand.trim()} ${oldModel.trim()} · ${numericStorage}GB · Powers on: ${turnsOn ? 'Yes' : 'No'}`,
      estimatedValue: null,
      inspectionPartnerId: null,
      finalOffer: null,
      status: 'estimated',
      createdAt: new Date().toISOString(),
    };
    onSubmitExchange(req);
    setOldBrand('');
    setOldModel('');
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        as="h1"
        title="Phone Exchange"
        description="Trade in your current device in three transparent stages: estimate, inspection, and final offer."
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {FLOW_STAGES.map((stage) => (
          <Card key={stage.step} surface="subtle" className="space-y-1 p-5">
            <p className="text-sm font-bold text-[#A36900] dark:text-[#F5B700]">{stage.step}</p>
            <p className="text-xs text-[#314E5E] dark:text-[#C8DCE6]">{stage.detail}</p>
          </Card>
        ))}
      </div>

      <Notice tone="warning" title="Exchange rules [TBD]">
        {POLICIES_TBD.exchangeInspectionPolicy.label}. {POLICIES_TBD.sellPriceEstimateFormula.label}.
      </Notice>

      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-8 items-start">
        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Start exchange request</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Current phone brand"
                placeholder="e.g. Samsung"
                value={oldBrand}
                error={errors.oldBrand}
                onChange={(e) => setOldBrand(e.target.value)}
              />
              <Input
                label="Current phone model"
                placeholder="e.g. Galaxy S21"
                value={oldModel}
                error={errors.oldModel}
                onChange={(e) => setOldModel(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Storage (GB)"
                type="number"
                value={storageGb}
                error={errors.storageGb}
                onChange={(e) => setStorageGb(e.target.value)}
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="exchange-target" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                  Target phone (optional)
                </label>
                <select
                  id="exchange-target"
                  value={targetPhoneId}
                  onChange={(e) => setTargetPhoneId(e.target.value)}
                  className="min-h-12 rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#0C1E28]/25 dark:hover:border-white/28 focus:border-[#B47A00] dark:focus:border-[#F5B700]"
                >
                  <option value="">Choose later</option>
                  {phones.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-center gap-3 min-h-12 text-sm text-[#1F3A47] dark:text-[#DCE8EF] cursor-pointer">
              <input
                type="checkbox"
                checked={turnsOn}
                onChange={(e) => setTurnsOn(e.target.checked)}
                className="h-4 w-4 accent-[#0C1E28] dark:accent-[#F5B700]"
              />
              <span>Device powers on normally</span>
            </label>

            <Button type="submit" variant="primary" fullWidth>
              Request exchange estimate
            </Button>
          </form>
        </Card>

        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Exchange requests</h2>
          {exchanges.length === 0 ? (
            <EmptyState
              title="No exchange requests yet"
              description="Submit your current device to see it move through the inspection partner dashboard."
            />
          ) : (
            <div className="space-y-3">
              {exchanges.map((item) => (
                <Card key={item.id} className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                      {item.oldDeviceSummary}
                    </span>
                  </div>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD] capitalize">
                    Status: {item.status.replace('_', ' ')} · Estimate: [TBD] · Final offer: [TBD]
                  </p>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
