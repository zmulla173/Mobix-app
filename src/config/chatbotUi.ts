/**
 * Pure configuration and client-side safety helpers for the Mobix AI Shopping Assistant UI.
 * Safe to import in both React components and Node unit tests.
 */

export const AI_DISCLOSURE_TITLE = 'Mobix AI Shopping Assistant';

export const AI_DISCLOSURE_SUBTITLE = 'Official website AI assistant · Not a human agent';

export const AI_DISCLOSURE_NOTICE =
  'You are chatting with the official Mobix website AI assistant. Answers come strictly from Mobix website content, live listings, and policies (TBD items noted). Never share OTPs, passwords, PINs, or card numbers.';

export interface ChatStarterPrompt {
  id: string;
  label: string;
  prompt: string;
  routeHint?: 'browse' | 'compare' | 'sell' | 'exchange' | 'orders' | 'support';
}

export const CHAT_STARTER_PROMPTS: readonly ChatStarterPrompt[] = [
  {
    id: 'find-phone',
    label: 'Find a phone by budget',
    prompt: 'Show refurbished phones under ₹40,000 with good battery health.',
    routeHint: 'browse',
  },
  {
    id: 'hinglish-find',
    label: 'Ask in Hinglish',
    prompt: '30000 ke andar best camera wala phone dikhao',
    routeHint: 'browse',
  },
  {
    id: 'compare',
    label: 'Compare specs & prices',
    prompt: 'Compare two popular smartphones side by side.',
    routeHint: 'compare',
  },
  {
    id: 'sell-estimate',
    label: 'Preliminary resale estimate',
    prompt: 'What is the preliminary resale price if I sell a used iPhone?',
    routeHint: 'sell',
  },
  {
    id: 'exchange',
    label: 'Exchange my phone',
    prompt: 'How do I exchange my old phone and get an estimate?',
    routeHint: 'exchange',
  },
  {
    id: 'orders',
    label: 'Track my order',
    prompt: 'Track my order status',
    routeHint: 'orders',
  },
  {
    id: 'policies',
    label: 'Delivery, warranty & returns',
    prompt: 'What are your delivery, warranty, payment, and return policies?',
    routeHint: 'support',
  },
  {
    id: 'human-support',
    label: 'Talk to customer service',
    prompt: 'I want to contact human customer service.',
    routeHint: 'support',
  },
] as const;

export interface SensitiveInputCheck {
  blocked: boolean;
  reasons: string[];
}

/**
 * Blocks messages that appear to contain OTPs, passwords, card numbers, CVVs, or PINs
 * before they leave the browser. Designed to avoid false positives on prices or storage specs.
 */
export function detectSensitiveChatInput(raw: string): SensitiveInputCheck {
  const text = raw.trim();
  if (!text) return { blocked: false, reasons: [] };

  const reasons: string[] = [];

  // Card number: 13 to 19 digits optionally separated by single spaces or hyphens.
  const cardMatch = text.match(/(?:^|\D)(?:\d[ -]?){13,19}(?:\D|$)/);
  if (cardMatch) {
    const digitsOnly = cardMatch[0].replace(/\D/g, '');
    if (digitsOnly.length >= 13 && digitsOnly.length <= 19) {
      reasons.push('Possible card number detected');
    }
  }

  // CVV / CVC with 3-4 digits.
  if (/\b(?:cvv|cvc)\s*(?:is|:|=)?\s*\d{3,4}\b/i.test(text)) {
    reasons.push('CVV/CVC code detected');
  }

  // OTP shared with digits (ignores harmless questions like "where do I get my OTP?").
  if (/\botp\s*(?:is|:|=)\s*\d{4,8}\b/i.test(text) || /\b\d{4,8}\s+is\s+my\s+otp\b/i.test(text)) {
    reasons.push('One-time password (OTP) detected');
  }

  // Password shared explicitly.
  if (/\b(?:my\s+)?password\s*(?:is|:|=)\s*\S+/i.test(text)) {
    reasons.push('Password detected');
  }

  // Bank/UPI/ATM/card PIN with 4-6 digits (does not trigger on "PIN code 560001" postal queries).
  if (
    /\b(?:upi|atm|card|debit|credit)\s+pin\s*(?:is|:|=)?\s*\d{4,6}\b/i.test(text) ||
    /(?<!\bcode\s)\bpin\s*(?:is|:|=)\s*\d{4,6}\b/i.test(text)
  ) {
    reasons.push('Payment or account PIN detected');
  }

  return {
    blocked: reasons.length > 0,
    reasons,
  };
}
