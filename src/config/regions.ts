import type { CountryCode, CountryConfig, Money } from '../types/domain.ts';

/**
 * Country registry. India (INR) launches first; structured for future expansion.
 */
export const DEFAULT_COUNTRY_CODE: CountryCode = 'IN';

export const COUNTRIES: Readonly<Record<CountryCode, CountryConfig>> = {
  IN: {
    code: 'IN',
    name: 'India',
    currency: 'INR',
    currencySymbol: '₹',
    locale: 'en-IN',
    postalCodeLabel: 'PIN code',
    isLaunched: true,
  },
  US: {
    code: 'US',
    name: 'United States',
    currency: 'USD',
    currencySymbol: '$',
    locale: 'en-US',
    postalCodeLabel: 'ZIP code',
    isLaunched: false,
  },
  GB: {
    code: 'GB',
    name: 'United Kingdom',
    currency: 'GBP',
    currencySymbol: '£',
    locale: 'en-GB',
    postalCodeLabel: 'Postcode',
    isLaunched: false,
  },
  AE: {
    code: 'AE',
    name: 'United Arab Emirates',
    currency: 'AED',
    currencySymbol: 'AED',
    locale: 'en-AE',
    postalCodeLabel: 'PO Box',
    isLaunched: false,
  },
  SG: {
    code: 'SG',
    name: 'Singapore',
    currency: 'SGD',
    currencySymbol: 'S$',
    locale: 'en-SG',
    postalCodeLabel: 'Postal code',
    isLaunched: false,
  },
};

export function formatMoney(money: Money, localeOverride?: string): string {
  const country = Object.values(COUNTRIES).find((c) => c.currency === money.currency);
  const locale = localeOverride ?? country?.locale ?? 'en-IN';
  const majorAmount = money.amountMinor / 100;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: money.currency,
    maximumFractionDigits: majorAmount % 1 === 0 ? 0 : 2,
  }).format(majorAmount);
}
