import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  AI_DISCLOSURE_NOTICE,
  AI_DISCLOSURE_SUBTITLE,
  AI_DISCLOSURE_TITLE,
  CHAT_STARTER_PROMPTS,
  detectSensitiveChatInput,
} from '../../src/config/chatbotUi.ts';

test('T10-01: explicit AI disclosure and starter prompts including human support exist', () => {
  assert.match(AI_DISCLOSURE_TITLE, /AI/i);
  assert.match(AI_DISCLOSURE_SUBTITLE, /not a human/i);
  assert.match(AI_DISCLOSURE_NOTICE, /OTP/i);
  assert.match(AI_DISCLOSURE_NOTICE, /password/i);
  assert.match(AI_DISCLOSURE_NOTICE, /PIN/i);
  assert.match(AI_DISCLOSURE_NOTICE, /card/i);
  assert.ok(CHAT_STARTER_PROMPTS.length >= 4);
  assert.ok(CHAT_STARTER_PROMPTS.some((p) => p.routeHint === 'support'));
});

test('T10-02: sensitive-input detector blocks OTP, password, card, CVV, and payment PIN without false positives', () => {
  // Should block sensitive secrets.
  assert.equal(detectSensitiveChatInput('My OTP is 482910').blocked, true);
  assert.equal(detectSensitiveChatInput('password: SuperSecret123').blocked, true);
  assert.equal(detectSensitiveChatInput('Card 4111 1111 1111 1111').blocked, true);
  assert.equal(detectSensitiveChatInput('CVV is 924').blocked, true);
  assert.equal(detectSensitiveChatInput('My UPI PIN is 1234').blocked, true);

  // Should allow normal marketplace queries (including INR prices & postal PIN codes).
  assert.equal(detectSensitiveChatInput('Refurbished iPhone under 35000 INR').blocked, false);
  assert.equal(detectSensitiveChatInput('Check delivery for PIN code 560001').blocked, false);
  assert.equal(detectSensitiveChatInput('Compare Pixel 8 and S24 Ultra 256GB').blocked, false);
  assert.equal(detectSensitiveChatInput('How do I reset my password?').blocked, false);
});

test('T10-03: ChatPhoneCard and ChatWidget use zero animation on phone/battery content and no unsafe HTML sinks', () => {
  const cardSource = fs.readFileSync(
    path.resolve('src/components/chat/ChatPhoneCard.tsx'),
    'utf8'
  );
  const widgetSource = fs.readFileSync(
    path.resolve('src/components/chat/ChatWidget.tsx'),
    'utf8'
  );

  // ChatPhoneCard must stay strictly static.
  assert.doesNotMatch(cardSource, /\banimate-|\btransition-|\bscale-|\bpulse\b/i);
  assert.match(cardSource, /PhoneImage/);
  assert.match(cardSource, /BatteryReadout/);

  // ChatWidget must never use raw HTML injection sinks.
  assert.doesNotMatch(widgetSource, /dangerouslySetInnerHTML|innerHTML|outerHTML|document\.write/);
  assert.match(widgetSource, /Confirm/);
  assert.match(widgetSource, /Cancel/);
  assert.match(widgetSource, /Talk to customer service/);
});
