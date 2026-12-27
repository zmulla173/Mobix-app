import { useState } from 'react';
import { Button, Card, Drawer, EmptyState, Input, Notice, SectionHeader } from '../../components/ui/index.ts';
import { POLICIES_TBD } from '../../config/policies.ts';
import { formatMoney } from '../../config/regions.ts';
import { useTheme } from '../../hooks/useTheme.tsx';
import type { Order, ReturnRequest } from '../../types/domain.ts';

interface OrdersPageProps {
  orders: readonly Order[];
  returns: readonly ReturnRequest[];
  onSubmitReturn: (orderId: string, reason: string) => void;
  onOpenBrowse: () => void;
}

const TIMELINE_STEPS = [
  'pending_payment',
  'confirmed',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
] as const;

const STEP_LABELS: Record<string, string> = {
  pending_payment: 'Pending payment',
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'Shipped',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  return_requested: 'Return requested',
};

export function OrdersPage({
  orders,
  returns,
  onSubmitReturn,
  onOpenBrowse,
}: OrdersPageProps) {
  const { theme } = useTheme();
  const [returnOrderId, setReturnOrderId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);

  const handleReturnSubmit = () => {
    if (!returnOrderId) return;
    if (reason.trim().length < 5) {
      setReasonError('Describe the return reason (at least 5 characters).');
      return;
    }
    onSubmitReturn(returnOrderId, reason.trim());
    setReason('');
    setReasonError(undefined);
    setReturnOrderId(null);
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        as="h1"
        title="Orders & Tracking"
        description="View your preview orders, tracking timeline, and return requests."
      />

      <Notice tone="info" title="Demo order state">
        Orders shown here are local preview records. Live orders sync via Cloud Firestore when
        signed in. {POLICIES_TBD.returnWindowHours.label}.
      </Notice>

      {orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="Complete the checkout preview from Cart & Checkout to see an order tracking timeline here."
          actionLabel="Browse phones"
          onAction={onOpenBrowse}
        />
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const existingReturn = returns.find((item) => item.orderId === order.id);
            const activeIdx = TIMELINE_STEPS.indexOf(
              order.status as (typeof TIMELINE_STEPS)[number]
            );

            return (
              <Card key={order.id} className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#0C1E28]/12 dark:border-white/12">
                  <div className="space-y-1">
                    <p className="font-mono text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{order.orderNumber}</p>
                    <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                      Placed {order.createdAt.slice(0, 10)} · PIN {order.postalCode} · Status:{' '}
                      <span className="font-semibold text-[#A36900] dark:text-[#F5B700]">
                        {STEP_LABELS[order.status] ?? order.status}
                      </span>
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-lg font-extrabold font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">
                      {formatMoney(order.total)}
                    </p>
                    <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Shipping/fees [TBD]</p>
                  </div>
                </div>

                <ul className="space-y-1 text-sm text-[#1F3A47] dark:text-[#DCE8EF]">
                  {order.items.map((item) => (
                    <li key={item.phoneId} className="flex justify-between gap-4">
                      <span>
                        {item.titleSnapshot}
                        {item.quantity > 1 ? ` × ${item.quantity}` : ''}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatMoney({
                          amountMinor: item.unitPrice.amountMinor * item.quantity,
                          currency: item.unitPrice.currency,
                        })}
                      </span>
                    </li>
                  ))}
                </ul>

                <ol
                  className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2"
                  aria-label="Order tracking timeline"
                >
                  {TIMELINE_STEPS.map((stage, idx) => {
                    const reached = activeIdx >= idx;
                    return (
                      <li
                        key={stage}
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          reached
                            ? 'bg-[#0C1E28] text-white border-[#0C1E28] dark:bg-[#F5B700] dark:text-[#0B1820] dark:border-[#F5B700] font-semibold'
                            : 'bg-white/55 dark:bg-[#08151E]/45 text-[#456272] dark:text-[#A9C0CD] border-[#0C1E28]/12 dark:border-white/12'
                        }`}
                      >
                        {STEP_LABELS[stage]}
                      </li>
                    );
                  })}
                </ol>

                {existingReturn ? (
                  <Notice tone="warning" title={`Return requested (${existingReturn.status})`}>
                    Reason: {existingReturn.reason}. Return eligibility and refund rules remain
                    [TBD].
                  </Notice>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    <Button variant="secondary" onClick={() => setReturnOrderId(order.id)}>
                      Request return (preview)
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Drawer
        open={Boolean(returnOrderId)}
        onClose={() => {
          setReturnOrderId(null);
          setReasonError(undefined);
        }}
        title="Request Return (Preview)"
        tone={theme}
      >
        <div className="space-y-4">
          <Notice tone="warning" title="Return policy [TBD]">
            {POLICIES_TBD.returnWindowHours.label}.
          </Notice>
          <Input
            label="Reason for return"
            placeholder="Describe the issue clearly"
            value={reason}
            error={reasonError}
            onChange={(e) => {
              setReason(e.target.value);
              if (reasonError) setReasonError(undefined);
            }}
          />
          <Button variant="primary" fullWidth onClick={handleReturnSubmit}>
            Submit return request
          </Button>
        </div>
      </Drawer>
    </div>
  );
}
