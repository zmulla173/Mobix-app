import type { TbdValue } from '../types/domain.ts';

/**
 * Unconfirmed business rules and legacy-doc feature flags.
 * Every unconfirmed policy MUST stay explicitly marked TBD until decided by the owner.
 * Do NOT replace `null` values with guessed numbers, fees, or SLAs.
 */

export const FEATURE_FLAGS = {
  /** F05 from GetSetMobiles docs — awaiting confirmation on keep/refund/hold rules. */
  reservationFlow: { enabled: false, status: 'TBD' as const },
  /** F09 PIN code check — awaiting eligible areas and courier list. */
  deliveryPinCheck: { enabled: true, status: 'TBD' as const },
  /** F10 24-hour return flow — awaiting return rules & start-time confirmation. */
  returnWindowFlow: { enabled: true, status: 'TBD' as const },
  /** F13 weekly/monthly admin sales reports. */
  adminSalesReports: { enabled: true, status: 'TBD' as const },
  /** F14 developer maintenance mode. */
  maintenanceMode: { enabled: true, status: 'TBD' as const },
  /** Master Prompt: explicitly no separate Deals page. */
  dealsPage: { enabled: false, status: 'LOCKED' as const },
} as const;

export const POLICIES_TBD = {
  reservationAmountMinor: {
    status: 'TBD',
    value: null,
    label: 'Reservation amount, refundability, and adjustment rules [TBD — docs note Rs 500]',
    referenceId: 'TBD-01',
  } satisfies TbdValue<number>,
  reservationHoldHours: {
    status: 'TBD',
    value: null,
    label: 'Reservation hold duration [TBD]',
    referenceId: 'TBD-01',
  } satisfies TbdValue<number>,
  sellVerificationRules: {
    status: 'TBD',
    value: null,
    label: 'IMEI/ownership verification and seller payout timing [TBD]',
    referenceId: 'TBD-02',
  } satisfies TbdValue<string>,
  sellPriceEstimateFormula: {
    status: 'TBD',
    value: null,
    label: 'Sell and exchange price estimate formula [TBD]',
    referenceId: 'TBD-03',
  } satisfies TbdValue<string>,
  exchangeInspectionPolicy: {
    status: 'TBD',
    value: null,
    label: 'Exchange inspection checklist and re-quote rules [TBD]',
    referenceId: 'TBD-04',
  } satisfies TbdValue<string>,
  deliverySlaAndFees: {
    status: 'TBD',
    value: null,
    label: 'Delivery areas, courier partner, and shipping fee [TBD — docs note 2–3 days]',
    referenceId: 'TBD-05',
  } satisfies TbdValue<string>,
  returnWindowHours: {
    status: 'TBD',
    value: null,
    label: 'Return window conditions and refund timeline [TBD — docs note 24 hours]',
    referenceId: 'TBD-06',
  } satisfies TbdValue<number>,
  warrantyPolicy: {
    status: 'TBD',
    value: null,
    label: 'Warranty duration, coverage, and provider [TBD]',
    referenceId: 'TBD-07',
  } satisfies TbdValue<string>,
  batterySourceRequirements: {
    status: 'TBD',
    value: null,
    label: 'Allowed battery health verification sources [TBD]',
    referenceId: 'TBD-08',
  } satisfies TbdValue<string>,
  marketplaceFees: {
    status: 'TBD',
    value: null,
    label: 'Listing fees and marketplace commission [TBD]',
    referenceId: 'TBD-09',
  } satisfies TbdValue<string>,
  sellerKycRequirements: {
    status: 'TBD',
    value: null,
    label: 'Seller KYC verification documents [TBD]',
    referenceId: 'TBD-10',
  } satisfies TbdValue<string>,
  supportHoursAndChannels: {
    status: 'TBD',
    value: null,
    label: 'Support channels, hours, and SLA [TBD]',
    referenceId: 'TBD-11',
  } satisfies TbdValue<string>,
  maintenanceBlockingMode: {
    status: 'TBD',
    value: null,
    label: 'Whether maintenance mode blocks active orders/payments [TBD]',
    referenceId: 'TBD-13',
  } satisfies TbdValue<boolean>,
} as const;
