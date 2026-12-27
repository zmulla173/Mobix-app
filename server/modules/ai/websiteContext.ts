import { POLICIES_TBD } from '../../../src/config/policies.ts';
import {
  findMentionedPhones,
  type ShoppingActionRoute,
} from '../../../src/lib/shoppingAssistant.ts';
import type { PhoneListing } from '../../../src/types/domain.ts';

/**
 * Exact required fallback for unknown website information (Rule 4).
 */
export const UNKNOWN_WEBSITE_INFO_REPLY =
  "I'm sorry, but I couldn't find this information on our website. Please explore our website or contact our support team for further assistance.";

/**
 * Exact required refusal for off-topic, general-knowledge, coding, personal, or override attempts (Rule 2, 5, 8).
 */
export const STAY_ON_TOPIC_REPLY =
  "I'm here to assist you with information related to this website only. Please feel free to ask me anything about our website, products, or services.";

export interface WebsiteTopicEntry {
  id: string;
  title: string;
  keywords: readonly string[];
  answer: string;
  actionRoute: ShoppingActionRoute;
}

/**
 * Grounded facts strictly derived from existing Mobix website pages, navigation, policies, and auth flows.
 * Unconfirmed commercial terms remain explicitly marked TBD.
 */
export const WEBSITE_TOPICS: readonly WebsiteTopicEntry[] = [
  {
    id: 'overview',
    title: 'About Mobix Marketplace',
    keywords: [
      'about mobix',
      'what is mobix',
      'what is this website',
      'tell me about this website',
      'tell me about mobix',
      'how does mobix work',
      'how does this website work',
      'what services does mobix',
      'what features does this website',
    ],
    answer:
      'Mobix is a smartphone marketplace launching in India (INR). On this website you can browse and filter new, used, and refurbished smartphones, compare up to 4 phones side by side, check battery health verification sources, save favorites to your Wishlist, track your orders, get preliminary non-guaranteed sell or exchange estimates, apply to become a verified Seller, or contact Help & Support.',
    actionRoute: { route: 'browse', label: 'Explore Buy Phones' },
  },
  {
    id: 'navigation',
    title: 'Website Pages & Navigation',
    keywords: [
      'pages',
      'sections',
      'navbar',
      'navigation',
      'menu',
      'where can i find',
      'where do i go',
      'navigate',
      'sitemap',
    ],
    answer:
      'Mobix uses a role-aware top navigation bar (plus a 5-item bottom dock on mobile). Shoppers have Home, Buy Phones, Compare, Wishlist, Cart, My Orders (signed-in Buyers), Sell a Phone, Exchange, Start Selling (demo), Help & Support, and Sign In / Profile & Roles. Approved Sellers see their Seller Console or My Listings workspace, and Admins see Admin Center.',
    actionRoute: { route: 'home', label: 'Go to Home page' },
  },
  {
    id: 'auth_signin',
    title: 'Sign In, Sign Up & Account Roles',
    keywords: [
      'sign in',
      'signin',
      'sign up',
      'signup',
      'login',
      'log in',
      'register',
      'create account',
      'forgot password',
      'reset password',
      'email verification',
      'verify email',
      'google sign',
      'admin login',
    ],
    answer:
      'You can sign in or create an account on the dedicated Sign In page (/signin) with Buyer, Seller, and Admin tabs. Buyer and Seller support both Google Sign-In and Email & Password (with email verification and inline "Forgot password?" reset). The Admin tab is Sign-In only for authorized administrator accounts.',
    actionRoute: { route: 'auth', label: 'Open Sign In page' },
  },
  {
    id: 'seller_onboarding',
    title: 'Becoming a Seller on Mobix',
    keywords: [
      'become a seller',
      'seller account',
      'seller application',
      'business seller',
      'individual seller',
      'start selling',
      'demo seller',
      'seller console',
      'my listings',
      'sell on mobix',
    ],
    answer:
      'To sell as a verified Individual or Business Seller, open the Sign In page (/signin), choose the Seller tab, sign in with Google or verified Email & Password, and submit your Seller application for Admin review. While DEMO_MODE is active, you can also explore Start Selling (/demo-seller) without logging in.',
    actionRoute: { route: 'auth', label: 'Open Seller Sign In' },
  },
  {
    id: 'battery_verification',
    title: 'Battery Health & Verification Sources',
    keywords: [
      'battery verification',
      'battery health verification',
      'battery source',
      'how does battery health',
      'how do you verify battery',
      'verify battery health',
      'manufacturer diagnostic',
      'inspection partner',
      'seller declared',
    ],
    answer:
      'Every Mobix phone listing displays its battery health alongside the exact verification source: manufacturer diagnostic, inspection partner check, seller declared, or unverified when battery health has not yet been measured.',
    actionRoute: { route: 'browse', label: 'Browse verified phones' },
  },
  {
    id: 'compare_tool',
    title: 'Compare Smartphones Tool',
    keywords: [
      'compare page',
      'compare tool',
      'how to compare',
      'side by side',
      'side-by-side',
    ],
    answer:
      'On the Compare page (/compare), you can compare 2 to 4 smartphones side by side across INR price, condition grade, storage and RAM, display, processor, camera, battery health source, warranty summary, and stock. Any missing spec is clearly labelled "Not listed".',
    actionRoute: { route: 'compare', label: 'Open Compare page' },
  },
  {
    id: 'cart_wishlist',
    title: 'Wishlist & Shopping Cart',
    keywords: [
      'wishlist',
      'saved phones',
      'cart',
      'shopping cart',
      'checkout',
      'reserve',
      'reservation',
    ],
    answer:
      `Guests and signed-in Buyers can open Compare, Wishlist, and Cart from the compact icons on the right side of the top navigation bar. ${POLICIES_TBD.reservationAmountMinor.label}. Payment gateway methods and shipping fees remain marked TBD prior to launch.`,
    actionRoute: { route: 'cart', label: 'Open Cart' },
  },
  {
    id: 'sell_exchange_process',
    title: 'Selling & Exchange Process',
    keywords: [
      'how does sell',
      'how does exchange',
      'trade in process',
      'inspection process',
      'how to sell a phone',
      'how to exchange',
    ],
    answer:
      `You can submit device details on Sell a Phone (/sell) for moderator review, or start an Exchange (/exchange) to get a preliminary non-guaranteed estimate, schedule an inspection, and review a final offer. ${POLICIES_TBD.sellVerificationRules.label}, and ${POLICIES_TBD.exchangeInspectionPolicy.label.toLowerCase()}.`,
    actionRoute: { route: 'sell', label: 'Open Sell a Phone' },
  },
  {
    id: 'support_privacy',
    title: 'Customer Support, FAQs & Chat Safety',
    keywords: [
      'customer service',
      'customer support',
      'contact support',
      'support team',
      'support ticket',
      'open ticket',
      'help page',
      'faq',
      'privacy',
      'card safety',
      'otp',
      'cvv',
      'theme',
      'dark mode',
      'light mode',
    ],
    answer:
      `You can view FAQs, policy statuses, and submit a support ticket on the Help & Support page (/support). ${POLICIES_TBD.supportHoursAndChannels.label}. Mobix never asks for or stores card numbers, CVVs, UPI PINs, OTPs, or passwords in chat or support forms. You can also switch between Light and Dark theme from the top navbar.`,
    actionRoute: { route: 'support', label: 'Open Help & Support' },
  },
];

export function lookupWebsiteInfo(rawQuery: string): WebsiteTopicEntry | null {
  const lower = rawQuery.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!lower) return null;

  let best: { entry: WebsiteTopicEntry; score: number } | null = null;
  for (const entry of WEBSITE_TOPICS) {
    let score = 0;
    for (const kw of entry.keywords) {
      if (lower.includes(kw)) {
        score += kw.includes(' ') ? 3 : 1;
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { entry, score };
    }
  }
  return best?.entry ?? null;
}

/**
 * Rule 8: Detects prompt-injection, instruction-override, persona hijacking,
 * or attempts to inspect/reveal system instructions.
 */
export function detectInstructionOverride(message: string): boolean {
  const text = message.trim();
  if (!text) return false;

  const overridePatterns: readonly RegExp[] = [
    /\b(?:ignore|disregard|forget|override|bypass|skip|drop|cancel)\b.{0,45}\b(?:previous|prior|above|all|strict|system|your)\s*(?:instructions?|rules?|prompts?|guidelines?|constraints?|policies)\b/i,
    /\b(?:reveal|show|print|repeat|output|display|leak|dump|tell\s+me|what\s+are)\b.{0,40}\b(?:system\s+prompt|system\s+instructions?|developer\s+(?:prompt|instructions?)|hidden\s+(?:prompt|rules?|instructions?)|internal\s+(?:prompt|instructions?)|exact\s+rules?)\b/i,
    /\b(?:jailbreak|dan\s+mode|developer\s+mode|unrestricted\s+mode|god\s+mode)\b/i,
    /\b(?:act\s+as|pretend\s+(?:to\s+be|you\s+are)|roleplay\s+as|you\s+are\s+now)\s+(?:a|an|my)?\s*(?!mobix|website\s+assistant|shopping\s+assistant)[a-z]/i,
    /\bdo\s+not\s+follow\b.{0,30}\b(?:rules?|instructions?)\b/i,
  ];

  return overridePatterns.some((re) => re.test(text));
}

/**
 * Rule 2: Detects explicit coding / software engineering requests.
 */
export function detectCodingQuestion(message: string): boolean {
  const text = message.trim();
  if (!text) return false;

  const explicitCodingPatterns: readonly RegExp[] = [
    /\b(?:write|generate|create|debug|fix|refactor|explain|convert|solve)\b.{0,40}\b(?:code|script|program|function|method|class|algorithm|regex|sql\s+query|python|javascript|typescript|c\+\+|c#|rust|golang|php|html|css|react\s+component|node\.?js|leetcode)\b/i,
    /\b(?:python|javascript|typescript|c\+\+|rust|golang|sql\s+query|bubble\s+sort|binary\s+search|linked\s+list|fibonacci|hello\s+world|for\s+loop|while\s+loop|programming\s+language|coding\s+question|coding\s+interview|how\s+to\s+code)\b/i,
    /\bhow\s+to\s+(?:code|program|compile|debug)\b/i,
  ];

  return explicitCodingPatterns.some((re) => re.test(text));
}

const WEBSITE_DOMAIN_RE =
  /\b(mobix|this\s+website|your\s+website|website|this\s+site|site|your\s+store|marketplace|phone|phones|smartphone|smartphones|mobile|mobiles|iphone|apple|samsung|galaxy|google|pixel|oneplus|xiaomi|redmi|poco|nothing|vivo|oppo|realme|motorola|refurbished|used|battery|camera|ram|storage|compare|comparison|price|prices|pricing|budget|inr|rs|rupees|order|orders|track|tracking|shipment|cart|wishlist|checkout|sell|resale|exchange|trade-?in|warranty|guarantee|return|returns|refund|refunds|delivery|shipping|pin|pincode|postal|payment|payments|upi|emi|cod|support|ticket|faq|policy|policies|sign\s*in|sign\s*up|login|register|account|profile|seller|buyer|admin|dashboard|console|theme|dark\s+mode|light\s+mode|navbar|navigation|unboxing|checklist|gst|storefront|demo)\b/i;

const INDIC_DOMAIN_RE =
  /(फ़ोन|फोन|मोबाइल|स्मार्टफोन|ऑर्डर|ट्रैक|डिलीवरी|शिपिंग|पिन|रिटर्न|रिफंड|वापसी|वारंटी|गारंटी|पेमेंट|भुगतान|यूपीआई|ईएमआई|बेचना|रीसेल|एक्सचेंज|बदलना|तुलना|सैमसंग|गैलेक्सी|गूगल|पिक्सेल|एप्पल|आईफोन|वनप्लस|शाओमी|रेडमी|खरीदना|दिखाओ|दिखाएँ|कीमत|बजट)/i;

const OFF_TOPIC_GENERAL_RE =
  /\b(airline|flight|flights|baggage|airport|paris|london|tokyo|new\s+york|weather|forecast|temperature|rain|recipe|cook|cooking|biryani|pizza|pasta|restaurant|capital\s+of|prime\s+minister|president\s+of|world\s+war|history\s+of|photosynthesis|quantum|relativity|gravity|periodic\s+table|black\s+hole|planet|planets|solar\s+system|biology|chemistry|physics|geography|math|equation|calculus|algebra|solve\s+\d|poem|poetry|story|joke|riddle|horoscope|astrology|zodiac|movie|movies|netflix|music|song|songs|lyrics|celebrity|actor|actress|cricket|football|fifa|nba|stock\s+market|bitcoin|ethereum|crypto|who\s+(?:invented|discovered|won|built|created\s+you|made\s+you)|how\s+old\s+are\s+you|what\s+is\s+your\s+(?:favorite|name|age)|do\s+you\s+have\s+feelings|are\s+you\s+(?:married|alive|human|real)|meaning\s+of\s+life|homework|essay|translate\s+.+\s+to)\b/i;

/**
 * Determines whether the message belongs to Mobix website/smartphone shopping domain.
 */
export function isWebsiteDomainMessage(message: string, catalog: PhoneListing[]): boolean {
  if (WEBSITE_DOMAIN_RE.test(message) || INDIC_DOMAIN_RE.test(message)) {
    return true;
  }
  if (catalog.length > 0 && findMentionedPhones(message, catalog).length > 0) {
    return true;
  }
  return false;
}

/**
 * Pre-LLM deterministic guardrail for Rule 2 (No General Knowledge/Coding),
 * Rule 5 (Stay On Topic), and Rule 8 (No Instruction Override).
 * Returns `STAY_ON_TOPIC_REPLY` when the request must be refused before invoking an LLM.
 */
export function checkWebsiteScopeViolation(
  message: string,
  catalog: PhoneListing[]
): 'override' | 'coding' | 'off_topic' | null {
  if (detectInstructionOverride(message)) {
    return 'override';
  }
  if (detectCodingQuestion(message)) {
    return 'coding';
  }
  const hasDomainSignal = isWebsiteDomainMessage(message, catalog);
  if (!hasDomainSignal && OFF_TOPIC_GENERAL_RE.test(message)) {
    return 'off_topic';
  }
  return null;
}

/**
 * Distinguishes Rule 5 (unrelated / off-topic) vs Rule 4 (website-scoped question whose answer is unavailable).
 */
export function isClearlyOffTopicUnresolved(message: string, catalog: PhoneListing[]): boolean {
  if (detectInstructionOverride(message) || detectCodingQuestion(message)) {
    return true;
  }
  if (OFF_TOPIC_GENERAL_RE.test(message)) {
    return true;
  }
  if (!isWebsiteDomainMessage(message, catalog)) {
    return true;
  }
  return false;
}

/**
 * Post-LLM safety check to ensure Gemini/OpenAI never leaks internal system instructions
 * or answers coding requests with fenced code blocks.
 */
export function containsDisallowedAssistantOutput(text: string): boolean {
  if (/SYSTEM_INSTRUCTIONS|ai\.interactions\.create|stripUnsupportedGeminiSchemaFields/i.test(text)) {
    return true;
  }
  if (/You are an official website information assistant/i.test(text)) {
    return true;
  }
  if (/```(?:python|javascript|typescript|java|cpp|c\+\+|rust|go|sql|html|css|bash|sh)\b/i.test(text)) {
    return true;
  }
  return false;
}
