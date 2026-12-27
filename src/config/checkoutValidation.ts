/**
 * Pure validation helpers for Stage 4 checkout, selling, exchange, and registration forms.
 * Reused across React screens and Stage 4 unit tests (and mirrored on server in Stages 6-9).
 */

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export interface CheckoutAddressInput {
  fullName: string;
  phone: string;
  street: string;
  city: string;
  postalCode: string;
}

export interface SellRequestInput {
  brand: string;
  model: string;
  ramGb: number;
  storageGb: number;
  expectedPriceInr: number;
}

export interface ExchangeInput {
  oldBrand: string;
  oldModel: string;
  storageGb: number;
  turnsOn: boolean;
}

export interface RegistrationInput {
  fullName: string;
  email: string;
  password: string;
  consentAccepted: boolean;
}

export function validateIndianPinCode(pin: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pin.trim());
}

export function validateCheckoutAddress(input: CheckoutAddressInput): ValidationResult {
  const errors: Record<string, string> = {};
  if (input.fullName.trim().length < 2) {
    errors.fullName = 'Enter the recipient full name.';
  }
  if (!/^[6-9][0-9]{9}$/.test(input.phone.trim())) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number.';
  }
  if (input.street.trim().length < 5) {
    errors.street = 'Enter the complete street address.';
  }
  if (input.city.trim().length < 2) {
    errors.city = 'Enter the city or town name.';
  }
  if (!validateIndianPinCode(input.postalCode)) {
    errors.postalCode = 'Enter a valid 6-digit Indian PIN code.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateSellRequest(input: SellRequestInput): ValidationResult {
  const errors: Record<string, string> = {};
  if (!input.brand.trim()) errors.brand = 'Select or enter a phone brand.';
  if (input.model.trim().length < 2) errors.model = 'Enter the phone model name.';
  if (!Number.isFinite(input.ramGb) || input.ramGb <= 0) {
    errors.ramGb = 'Enter a valid RAM size in GB.';
  }
  if (!Number.isFinite(input.storageGb) || input.storageGb <= 0) {
    errors.storageGb = 'Enter a valid storage size in GB.';
  }
  if (!Number.isFinite(input.expectedPriceInr) || input.expectedPriceInr < 500) {
    errors.expectedPriceInr = 'Enter an expected price of at least ₹500.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateExchangeRequest(input: ExchangeInput): ValidationResult {
  const errors: Record<string, string> = {};
  if (!input.oldBrand.trim()) errors.oldBrand = 'Enter your current phone brand.';
  if (input.oldModel.trim().length < 2) errors.oldModel = 'Enter your current phone model.';
  if (!Number.isFinite(input.storageGb) || input.storageGb <= 0) {
    errors.storageGb = 'Enter valid storage size in GB.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateRegistration(input: RegistrationInput): ValidationResult {
  const errors: Record<string, string> = {};
  if (input.fullName.trim().length < 2) {
    errors.fullName = 'Enter your full name.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }
  if (input.password.length < 8) {
    errors.password = 'Use at least 8 characters for your password.';
  }
  if (!input.consentAccepted) {
    errors.consentAccepted = 'Explicit privacy consent is required to create an account (DPDP Act 2023).';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function canAdvanceCheckoutStep(
  currentStep: 1 | 2 | 3,
  cartCount: number,
  addressValid: boolean,
  paymentMethod: string
): boolean {
  if (currentStep === 1) return cartCount > 0;
  if (currentStep === 2) return addressValid;
  if (currentStep === 3) return Boolean(paymentMethod);
  return false;
}
