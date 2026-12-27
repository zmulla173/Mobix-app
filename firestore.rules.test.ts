/**
 * Dirty Dozen Security Specification Verification Suite for Mobix firestore.rules.
 *
 * Note: Full dynamic evaluation via @firebase/rules-unit-testing requires the Java
 * Firestore Emulator runtime. This suite verifies the exact structural rule gates
 * backing every Dirty Dozen attack vector in security_spec.md.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');

test('Dirty Dozen 1-4: ID poisoning, self-admin signup, role escalation, shadow ghost fields', () => {
  assert.match(rules, /function isValidId\(id\)[\s\S]*id\.size\(\) <= 128[\s\S]*id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
  assert.match(rules, /incoming\(\)\.role == 'buyer'/);
  assert.match(rules, /incoming\(\)\.role == existing\(\)\.role/);
  assert.match(rules, /data\.keys\(\)\.hasAll\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
});

test('Dirty Dozen 5-8: Email spoof, PII blanket read, orphaned wishlist, PCI fields', () => {
  assert.match(rules, /function isBootstrappedAdmin\(\)[\s\S]*isVerifiedUser\(\)[\s\S]*request\.auth\.token\.email == 'zmulla173@gmail\.com'/);
  assert.doesNotMatch(rules, /allow\s+(read|get|list)\s*:\s*if\s+isSignedIn\(\)\s*;/);
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/phones\/\$\(phoneId\)\)/);
  assert.doesNotMatch(rules, /'(cardNumber|cvv|expiry|upiPin|otp|password)'/);
});

test('Dirty Dozen 9-12: Seller self-approval, value poisoning, terminal lock, audit tamper', () => {
  assert.match(rules, /incoming\(\)\.status == 'pending_review'/);
  assert.match(rules, /incoming\(\)\.status in \['draft', 'pending_review', 'sold', 'archived'\]/);
  assert.match(rules, /existing\(\)\.status == 'draft' && incoming\(\)\.status == 'pending_review'/);
  assert.match(rules, /incoming\(\)\.approvalStatus == 'pending'/);
  assert.match(rules, /incoming\(\)\.approvalStatus == existing\(\)\.approvalStatus/);
  assert.match(rules, /match \/demoListings\/\{demoId\}[\s\S]*allow create: if isAdmin\(\)/);
  assert.match(rules, /allow update:\s*if isVerifiedUser\(\)[\s\S]*isValidSupportTicket\(incoming\(\)\)/);
  assert.match(rules, /existing\(\)\.status != 'closed'/);
  assert.match(rules, /match \/auditLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);
});

test('Security Hardening: server-authoritative orders/payments, verified-purchase returns/reviews, approved sellers, and enquiry messages', () => {
  // Client create disabled on /orders and /payments
  assert.match(rules, /match \/orders\/\{orderId\}[\s\S]*allow create: if false;/);
  assert.match(rules, /match \/payments\/\{paymentId\}[\s\S]*allow create: if false;/);

  // Paid/fulfilled order status required for /returns and /reviews
  assert.match(
    rules,
    /match \/returns\/\{returnId\}[\s\S]*exists\(\/databases\/\$\(database\)\/documents\/orders\/\$\(incoming\(\)\.orderId\)\)[\s\S]*status in \['confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'\]/
  );
  assert.match(
    rules,
    /match \/reviews\/\{reviewId\}[\s\S]*exists\(\/databases\/\$\(database\)\/documents\/orders\/\$\(incoming\(\)\.orderId\)\)[\s\S]*status in \['confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'\]/
  );

  // Approved seller gate & seller.id == sellerId on /phones create
  assert.match(rules, /match \/phones\/\{phoneId\}[\s\S]*incoming\(\)\.seller\.id == incoming\(\)\.sellerId/);
  assert.match(rules, /match \/phones\/\{phoneId\}[\s\S]*approvalStatus == 'approved'/);

  // Enquiries parent excludes 'messages' from participant updates and subcollection is append-only with getAfter
  const enquiryBlock = rules.slice(rules.indexOf('match /enquiries/{enquiryId}'), rules.indexOf('match /reports/{reportId}'));
  assert.match(enquiryBlock, /affectedKeys\(\)\.hasOnly\(\[\s*'lastMessage', 'status', 'updatedAt'\s*\]\)/);
  assert.doesNotMatch(enquiryBlock, /affectedKeys\(\)\.hasOnly\(\[\s*'messages'/);
  assert.match(enquiryBlock, /match \/messages\/\{messageId\}[\s\S]*getAfter\(\/databases\/\$\(database\)\/documents\/enquiries\/\$\(enquiryId\)\)\.data\.updatedAt == request\.time/);
  assert.match(enquiryBlock, /match \/messages\/\{messageId\}[\s\S]*allow update, delete: if false;/);
});

