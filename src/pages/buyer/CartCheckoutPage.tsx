import { Check, Minus, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PhoneImage } from '../../components/phones/PhoneImage.tsx';
import { Button, Card, EmptyState, Input, Notice, SectionHeader } from '../../components/ui/index.ts';
import {
  canAdvanceCheckoutStep,
  validateCheckoutAddress,
  validateIndianPinCode,
} from '../../config/checkoutValidation.ts';
import { POLICIES_TBD } from '../../config/policies.ts';
import { formatMoney } from '../../config/regions.ts';
import type { Order, PaymentMethod, PhoneListing } from '../../types/domain.ts';

interface CartCheckoutPageProps {
  cartPhones: readonly PhoneListing[];
  onRemoveFromCart: (phoneId: string) => void;
  onOpenBrowse: () => void;
  onPlaceMockOrder: (order: Order) => void;
  onOpenOrders: () => void;
}

const STEPS = [
  { number: 1 as const, label: 'Cart' },
  { number: 2 as const, label: 'Address & PIN' },
  { number: 3 as const, label: 'Payment method' },
  { number: 4 as const, label: 'Confirmation' },
];

export function CartCheckoutPage({
  cartPhones,
  onRemoveFromCart,
  onOpenBrowse,
  onPlaceMockOrder,
  onOpenOrders,
}: CartCheckoutPageProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [pinCheckNote, setPinCheckNote] = useState<string | null>(null);
  const [addressErrors, setAddressErrors] = useState<Record<string, string>>({});
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [createdOrderNumber, setCreatedOrderNumber] = useState<string | null>(null);

  const getQty = (item: PhoneListing): number => {
    const maxAllowed = Math.max(1, item.stockQty || 1);
    const stored = quantities[item.id] ?? 1;
    return Math.min(maxAllowed, Math.max(1, stored));
  };

  const adjustQty = (item: PhoneListing, delta: number) => {
    const maxAllowed = Math.max(1, item.stockQty || 1);
    setQuantities((prev) => {
      const current = prev[item.id] ?? 1;
      const next = Math.min(maxAllowed, Math.max(1, current + delta));
      return { ...prev, [item.id]: next };
    });
  };

  const totalUnits = cartPhones.reduce((sum, item) => sum + getQty(item), 0);
  const subtotalMinor = cartPhones.reduce(
    (sum, item) => sum + item.price.amountMinor * getQty(item),
    0
  );

  const handleCheckPin = () => {
    if (!validateIndianPinCode(postalCode)) {
      setPinCheckNote('Enter a valid 6-digit Indian PIN code to check delivery status.');
      return;
    }
    setPinCheckNote(
      `PIN ${postalCode.trim()} format is valid. ${POLICIES_TBD.deliverySlaAndFees.label}.`
    );
  };

  const handleAddressNext = () => {
    const validation = validateCheckoutAddress({ fullName, phone, street, city, postalCode });
    setAddressErrors(validation.errors);
    if (canAdvanceCheckoutStep(2, cartPhones.length, validation.valid, paymentMethod)) {
      setStep(3);
    }
  };

  const handleConfirmOrder = () => {
    const now = new Date().toISOString();
    const orderNumber = `MOB-DEMO-${Math.floor(100000 + Math.random() * 900000)}`;
    const mockOrder: Order = {
      id: `mock_order_${Date.now()}`,
      orderNumber,
      userId: 'demo_buyer',
      reservationId: null,
      items: cartPhones.map((item) => ({
        phoneId: item.id,
        titleSnapshot: item.title,
        unitPrice: item.price,
        quantity: getQty(item),
      })),
      postalCode: postalCode.trim(),
      countryCode: 'IN',
      subtotal: { amountMinor: subtotalMinor, currency: 'INR' },
      shipping: null,
      discount: { amountMinor: 0, currency: 'INR' },
      total: { amountMinor: subtotalMinor, currency: 'INR' },
      status: 'pending_payment',
      timeline: [
        {
          status: 'pending_payment',
          note: `Mock preview order created (${paymentMethod.toUpperCase()}). Real server payment verification arrives in Stage 8.`,
          createdAt: now,
        },
      ],
      deliveredAt: null,
      createdAt: now,
    };
    onPlaceMockOrder(mockOrder);
    setCreatedOrderNumber(orderNumber);
    setStep(4);
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        as="h1"
        title="Cart & Checkout"
        description="Multi-step checkout preview. No real charges or card details are collected."
      />

      {/* Stepper */}
      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-3" aria-label="Checkout progress">
        {STEPS.map((item) => {
          const isCurrent = step === item.number;
          const isDone = step > item.number;
          return (
            <li
              key={item.number}
              aria-current={isCurrent ? 'step' : undefined}
              className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2 ${
                isCurrent
                  ? 'bg-[#0C1E28] text-white border-[#0C1E28] dark:bg-[#F5B700] dark:text-[#0B1820] dark:border-[#F5B700] font-bold'
                  : isDone
                    ? 'bg-white/70 dark:bg-[#0B1A24]/60 text-[#0C1E28] dark:text-[#F4F8FB] border-emerald-500/45 font-medium backdrop-blur-md'
                    : 'bg-white/45 dark:bg-[#0B1A24]/40 text-[#456272] dark:text-[#A9C0CD] border-[#0C1E28]/12 dark:border-white/12 backdrop-blur-md'
              }`}
            >
              <span className="tabular-nums font-mono">
                {isDone ? <Check className="h-4 w-4 inline text-emerald-600 dark:text-[#4ADE80]" aria-hidden="true" /> : `${item.number}.`}
              </span>
              <span className="truncate">{item.label}</span>
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <>
          {cartPhones.length === 0 ? (
            <EmptyState
              title="Your cart is empty"
              description="Add a phone from Browse or Quick View to preview the checkout steps."
              actionLabel="Browse phones"
              onAction={onOpenBrowse}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
              <div className="space-y-4">
                {cartPhones.map((item) => {
                  const media = item.media.find((m) => m.isPrimary) ?? item.media[0];
                  const qty = getQty(item);
                  const maxQty = Math.max(1, item.stockQty || 1);
                  return (
                    <Card key={item.id} className="flex flex-col sm:flex-row gap-4 p-4">
                      <div className="w-full sm:w-32 shrink-0 rounded-xl overflow-hidden border border-[#0C1E28]/12 dark:border-white/12 mobix-studio-pedestal">
                        <PhoneImage src={media?.url} alt={media?.altText ?? item.title} title={item.model} />
                      </div>
                      <div className="flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                            {item.brand} ·{' '}
                            <span className={item.isMockData || item.isDemo ? 'text-[#A36900] dark:text-[#F5B700]' : 'text-emerald-700 dark:text-[#86EFAC]'}>
                              {item.isMockData || item.isDemo ? 'DEMO' : 'Verified'}
                            </span>
                          </p>
                          <h2 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{item.title}</h2>
                          <p className="text-xs text-[#456272] dark:text-[#A9C0CD] tabular-nums">
                            {item.ramGb}GB / {item.storageGb}GB · {item.color}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="font-mono font-bold tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">
                            {formatMoney({
                              amountMinor: item.price.amountMinor * qty,
                              currency: item.price.currency,
                            })}
                          </span>

                          <div className="flex items-center gap-3">
                            <div className="inline-flex items-center rounded-xl border border-[#0C1E28]/14 dark:border-white/16 bg-white/75 dark:bg-[#08151E]/55">
                              <button
                                type="button"
                                onClick={() => adjustQty(item, -1)}
                                disabled={qty <= 1}
                                aria-label={`Decrease quantity of ${item.model}`}
                                className="inline-flex items-center justify-center h-9 w-9 text-[#0C1E28] dark:text-[#F4F8FB] disabled:opacity-40 cursor-pointer hover:text-[#B47A00] dark:hover:text-[#F5B700]"
                              >
                                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <span className="px-2.5 text-xs font-mono font-bold tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => adjustQty(item, 1)}
                                disabled={qty >= maxQty}
                                aria-label={`Increase quantity of ${item.model}`}
                                className="inline-flex items-center justify-center h-9 w-9 text-[#0C1E28] dark:text-[#F4F8FB] disabled:opacity-40 cursor-pointer hover:text-[#B47A00] dark:hover:text-[#F5B700]"
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => onRemoveFromCart(item.id)}
                              className="inline-flex items-center gap-1.5 min-h-11 px-3 text-xs font-medium text-[#456272] dark:text-[#A9C0CD] hover:text-rose-600 dark:hover:text-[#F87171] cursor-pointer transition-colors"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              <span>Remove</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>

              <Card className="space-y-4">
                <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Summary</h2>
                <dl className="space-y-2 text-sm border-y border-[#0C1E28]/12 dark:border-white/12 py-4">
                  <div className="flex justify-between">
                    <dt className="text-[#456272] dark:text-[#A9C0CD]">Subtotal ({totalUnits})</dt>
                    <dd className="font-mono font-bold tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">
                      {formatMoney({ amountMinor: subtotalMinor, currency: 'INR' })}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#456272] dark:text-[#A9C0CD]">Shipping &amp; fees</dt>
                    <dd className="text-[#314E5E] dark:text-[#C8DCE6] text-right">[TBD]</dd>
                  </div>
                </dl>
                <Button variant="primary" fullWidth onClick={() => setStep(2)}>
                  Continue to address
                </Button>
                <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                  {POLICIES_TBD.marketplaceFees.label}.
                </p>
              </Card>
            </div>
          )}
        </>
      )}

      {step === 2 && (
        <Card className="max-w-2xl space-y-5">
          <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Delivery Address &amp; PIN Check</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Recipient full name"
              value={fullName}
              error={addressErrors.fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            <Input
              label="Mobile number (India)"
              placeholder="10-digit number"
              value={phone}
              error={addressErrors.phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <Input
            label="Street address"
            value={street}
            error={addressErrors.street}
            onChange={(e) => setStreet(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-4 items-end">
            <Input
              label="City"
              value={city}
              error={addressErrors.city}
              onChange={(e) => setCity(e.target.value)}
            />
            <Input
              label="PIN code"
              placeholder="6 digits"
              value={postalCode}
              error={addressErrors.postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
            />
            <Button variant="secondary" onClick={handleCheckPin}>
              Check PIN
            </Button>
          </div>
          {pinCheckNote && (
            <Notice tone="info" title="Delivery check">
              {pinCheckNote}
            </Notice>
          )}
          <div className="flex flex-wrap gap-3 pt-2">
            <Button variant="secondary" onClick={() => setStep(1)}>
              Back to cart
            </Button>
            <Button variant="primary" onClick={handleAddressNext}>
              Continue to payment method
            </Button>
          </div>
        </Card>
      )}

      {step === 3 && (
        <Card className="max-w-2xl space-y-5">
          <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Payment Method (Preview Only)</h2>
          <Notice tone="info" title="PCI DSS safety notice">
            Mobix never asks for or stores card numbers, CVVs, expiry dates, or UPI PINs. Payment
            verification happens server-side in test mode.
          </Notice>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF] mb-2">Choose payment mode</legend>
            {(
              [
                { id: 'upi', label: 'UPI (via payment gateway)' },
                { id: 'card', label: 'Card (collected strictly by gateway, never stored here)' },
                { id: 'netbanking', label: 'Netbanking (via payment gateway)' },
              ] as const
            ).map((option) => (
              <label
                key={option.id}
                className={`flex items-center gap-3 min-h-12 px-4 py-3 rounded-xl border cursor-pointer text-sm transition-colors ${
                  paymentMethod === option.id
                    ? 'border-[#0C1E28] dark:border-[#F5B700] bg-white/85 dark:bg-white/10 font-semibold text-[#0C1E28] dark:text-[#F4F8FB]'
                    : 'border-[#0C1E28]/14 dark:border-white/14 bg-white/55 dark:bg-[#08151E]/45 text-[#314E5E] dark:text-[#C8DCE6] hover:border-[#0C1E28]/30 dark:hover:border-white/28'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === option.id}
                  onChange={() => setPaymentMethod(option.id)}
                  className="accent-[#0C1E28] dark:accent-[#F5B700]"
                />
                <span>{option.label}</span>
              </label>
            ))}
          </fieldset>

          <div className="flex justify-between items-center border-t border-[#0C1E28]/12 dark:border-white/12 pt-4 text-sm">
            <span className="text-[#456272] dark:text-[#A9C0CD]">Subtotal (shipping &amp; fees [TBD])</span>
            <span className="text-lg font-extrabold font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">
              {formatMoney({ amountMinor: subtotalMinor, currency: 'INR' })}
            </span>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setStep(2)}>
              Back to address
            </Button>
            <Button variant="primary" onClick={handleConfirmOrder}>
              Create preview order
            </Button>
          </div>
        </Card>
      )}

      {step === 4 && (
        <Card className="max-w-xl space-y-4">
          <Notice tone="success" title="Mock preview order created">
            Order reference <span className="font-mono font-semibold">{createdOrderNumber}</span>{' '}
            is saved locally in pending payment state. No money was charged.
          </Notice>
          <p className="text-sm text-[#314E5E] dark:text-[#C8DCE6]">
            Track the order timeline or test a return request preview from the Orders screen.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" onClick={onOpenOrders}>
              View orders
            </Button>
            <Button variant="secondary" onClick={onOpenBrowse}>
              Continue browsing
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
