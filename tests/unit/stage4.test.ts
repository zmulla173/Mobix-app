import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  canAdvanceCheckoutStep,
  validateCheckoutAddress,
  validateExchangeRequest,
  validateIndianPinCode,
  validateRegistration,
  validateSellRequest,
} from '../../src/config/checkoutValidation.ts';

test('T4-01: Indian PIN code and checkout address validation work accurately', () => {
  assert.equal(validateIndianPinCode('560001'), true);
  assert.equal(validateIndianPinCode('012345'), false);
  assert.equal(validateIndianPinCode('5600'), false);

  const invalid = validateCheckoutAddress({
    fullName: 'A',
    phone: '12345',
    street: 'Hi',
    city: '',
    postalCode: '000000',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.fullName);
  assert.ok(invalid.errors.phone);
  assert.ok(invalid.errors.street);
  assert.ok(invalid.errors.city);
  assert.ok(invalid.errors.postalCode);

  const valid = validateCheckoutAddress({
    fullName: 'Aarav Sharma',
    phone: '9876543210',
    street: '14 MG Road, Indiranagar',
    city: 'Bengaluru',
    postalCode: '560038',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test('T4-02: checkout stepper guards empty cart and invalid address', () => {
  assert.equal(canAdvanceCheckoutStep(1, 0, true, 'upi'), false);
  assert.equal(canAdvanceCheckoutStep(1, 1, false, 'upi'), true);
  assert.equal(canAdvanceCheckoutStep(2, 1, false, 'upi'), false);
  assert.equal(canAdvanceCheckoutStep(2, 1, true, 'upi'), true);
  assert.equal(canAdvanceCheckoutStep(3, 1, true, ''), false);
  assert.equal(canAdvanceCheckoutStep(3, 1, true, 'upi'), true);
});

test('T4-03: sell and exchange validators enforce required specs and minimum price', () => {
  const badSell = validateSellRequest({
    brand: '',
    model: 'X',
    ramGb: 0,
    storageGb: -1,
    expectedPriceInr: 100,
  });
  assert.equal(badSell.valid, false);

  const okSell = validateSellRequest({
    brand: 'Apple',
    model: 'iPhone 13',
    ramGb: 4,
    storageGb: 128,
    expectedPriceInr: 25000,
  });
  assert.equal(okSell.valid, true);

  const badExchange = validateExchangeRequest({
    oldBrand: '',
    oldModel: 'S',
    storageGb: 0,
    turnsOn: true,
  });
  assert.equal(badExchange.valid, false);
});

test('T4-04: registration enforces DPDP explicit consent and password length', () => {
  const missingConsent = validateRegistration({
    fullName: 'Meera Nair',
    email: 'meera@example.com',
    password: 'StrongPassword1',
    consentAccepted: false,
  });
  assert.equal(missingConsent.valid, false);
  assert.ok(missingConsent.errors.consentAccepted);

  const valid = validateRegistration({
    fullName: 'Meera Nair',
    email: 'meera@example.com',
    password: 'StrongPassword1',
    consentAccepted: true,
  });
  assert.equal(valid.valid, true);
});

test('T4-05: Stage 4 checkout form never renders card number, CVV, or OTP input fields', () => {
  const checkoutSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/pages/buyer/CartCheckoutPage.tsx'),
    'utf8'
  );
  assert.doesNotMatch(checkoutSrc, /name=["'](cardNumber|cvv|cvc|expiry|otp)["']/i);
  assert.doesNotMatch(checkoutSrc, /placeholder=["'][^"']*(card number|cvv|otp)[^"']*["']/i);
});
