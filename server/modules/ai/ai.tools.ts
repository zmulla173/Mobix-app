import crypto from 'node:crypto';
import { validateIndianPinCode } from '../../../src/config/checkoutValidation.ts';
import { POLICIES_TBD } from '../../../src/config/policies.ts';
import { formatMoney } from '../../../src/config/regions.ts';
import {
  buildPhoneComparison,
  estimatePreliminaryResalePrice,
  findMentionedPhones,
  rankPhonesByRequirement,
  type OrderStatusSummary,
  type PreliminaryResaleEstimate,
  type ShoppingActionRoute,
  type ShoppingComparisonData,
  type ShoppingRequirement,
} from '../../../src/lib/shoppingAssistant.ts';
import { filterAndSortPhones } from '../../../src/services/mockPhoneRepository.ts';
import type { ChatToolConfirmation, PhoneListing } from '../../../src/types/domain.ts';
import type { UserRole } from '../../../src/types/roles.ts';
import { auditStore } from '../audit/audit.store.ts';
import { ordersStore } from '../cart-orders/orders.store.ts';
import { catalogStore } from '../catalog/catalog.store.ts';
import { postSaleStore } from '../post-sale/postSale.store.ts';
import { lookupWebsiteInfo, UNKNOWN_WEBSITE_INFO_REPLY, WEBSITE_TOPICS } from './websiteContext.ts';

export interface AiUserContext {
  userId: string;
  role: UserRole;
  email: string;
}

export interface PendingConfirmationInternal {
  confirmation: ChatToolConfirmation;
  ownerUserId: string;
  actionType: 'add_to_wishlist' | 'add_to_cart' | 'create_support_ticket';
  payload: Record<string, unknown>;
  expiresAtMs: number;
}

const CONFIRMATION_TTL_MS = 15 * 60 * 1000;

export class AiConfirmationStore {
  private readonly items = new Map<string, PendingConfirmationInternal>();

  clear(): void {
    this.items.clear();
  }

  create(params: {
    ownerUserId: string;
    toolName: string;
    actionType: PendingConfirmationInternal['actionType'];
    summary: string;
    details: Record<string, string>;
    payload: Record<string, unknown>;
  }): PendingConfirmationInternal {
    const confirmationId = `cfm_${crypto.randomUUID()}`;
    const record: PendingConfirmationInternal = {
      confirmation: {
        confirmationId,
        toolName: params.toolName,
        summary: params.summary,
        details: params.details,
        status: 'pending',
      },
      ownerUserId: params.ownerUserId,
      actionType: params.actionType,
      payload: params.payload,
      expiresAtMs: Date.now() + CONFIRMATION_TTL_MS,
    };
    this.items.set(confirmationId, record);
    return record;
  }

  get(confirmationId: string): PendingConfirmationInternal | null {
    const entry = this.items.get(confirmationId);
    if (!entry) return null;
    if (entry.confirmation.status === 'pending' && Date.now() > entry.expiresAtMs) {
      entry.confirmation = { ...entry.confirmation, status: 'expired' };
    }
    return entry;
  }

  setStatus(
    confirmationId: string,
    status: ChatToolConfirmation['status']
  ): PendingConfirmationInternal | null {
    const entry = this.items.get(confirmationId);
    if (!entry) return null;
    entry.confirmation = { ...entry.confirmation, status };
    return entry;
  }
}

export const aiConfirmationStore = new AiConfirmationStore();

/** OpenAI Responses API & Gemini function tool definitions. */
export const OPENAI_TOOL_DEFINITIONS = [
  {
    type: 'function',
    name: 'search_phones',
    description:
      'Search live Mobix smartphone listings with filters for budget, brand, condition, storage, RAM, and use-case requirements. Always call before citing any price, stock, battery health, or warranty.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional keyword search (model, brand, spec).' },
        brand: { type: 'string', description: 'Optional brand filter (e.g., Apple, Samsung, Google, OnePlus).' },
        listingType: { type: 'string', enum: ['new', 'used', 'refurbished'] },
        minPriceInr: { type: 'number', description: 'Optional minimum budget in INR rupees.' },
        maxPriceInr: { type: 'number', description: 'Optional maximum budget in INR rupees.' },
        minStorageGb: { type: 'integer', description: 'Optional minimum storage in GB.' },
        minRamGb: { type: 'integer', description: 'Optional minimum RAM in GB.' },
        requirement: {
          type: 'string',
          enum: ['camera', 'gaming', 'battery', 'compact', 'value', '5g', 'storage'],
          description: 'Optional user priority used to rank matching real listings.',
        },
        limit: { type: 'integer', minimum: 1, maximum: 6 },
      },
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'compare_phones',
    description:
      'Compare 2 to 4 actual Mobix smartphone listings side-by-side by price, condition, battery health, storage/RAM, camera, display, processor, warranty, and stock. Never fabricate missing specifications.',
    parameters: {
      type: 'object',
      properties: {
        phoneIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional explicit listing IDs to compare.',
        },
        query: {
          type: 'string',
          description: 'Optional model names or text describing phones to compare.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'estimate_resale_price',
    description:
      'Provide a preliminary, NON-GUARANTEED resale or exchange estimate range based strictly on comparable active Mobix marketplace listings. Never present this as a guaranteed offer.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Phone brand/model the customer wants to sell or exchange.' },
        condition: { type: 'string', enum: ['new', 'used', 'refurbished'] },
        intent: { type: 'string', enum: ['sell', 'exchange'] },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'check_delivery_pin',
    description:
      'Validate an Indian 6-digit postal PIN code format. Serviceability and shipping fees remain TBD.',
    parameters: {
      type: 'object',
      properties: {
        postalCode: { type: 'string' },
      },
      required: ['postalCode'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'get_my_orders',
    description:
      'List the signed-in user\'s own orders and statuses. Never exposes other users\' orders or returns orders to unauthenticated guests.',
    parameters: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'get_policy_status',
    description:
      'Look up current policy status (TBD placeholders) for returns, warranty, delivery, payment, sell estimate, exchange, reservations, fees, or support.',
    parameters: {
      type: 'object',
      properties: {
        topic: {
          type: 'string',
          enum: [
            'returns',
            'warranty',
            'delivery',
            'payment',
            'sell_estimate',
            'exchange',
            'reservations',
            'fees',
            'support',
          ],
        },
      },
      required: ['topic'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'propose_add_to_wishlist',
    description:
      'Propose adding a phone to the signed-in user\'s wishlist. Requires explicit user confirmation before executing.',
    parameters: {
      type: 'object',
      properties: {
        phoneId: { type: 'string' },
      },
      required: ['phoneId'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'propose_add_to_cart',
    description:
      'Propose adding a phone to the signed-in user\'s cart. Requires explicit user confirmation before executing.',
    parameters: {
      type: 'object',
      properties: {
        phoneId: { type: 'string' },
        quantity: { type: 'integer', minimum: 1, maximum: 5 },
      },
      required: ['phoneId'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'propose_create_support_ticket',
    description:
      'Propose opening a customer support ticket. Requires explicit user confirmation before executing.',
    parameters: {
      type: 'object',
      properties: {
        subject: { type: 'string' },
        message: { type: 'string' },
      },
      required: ['subject'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'search_approved_help',
    description:
      'Search approved Mobix help documents (knowledge/approved/ only). Cite the document title and source path when answering; abstain if no relevant chunk is returned.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'get_website_info',
    description:
      'Retrieve verified facts about Mobix website pages, navigation bar, Sign In / Sign Up for Buyer/Seller/Admin, seller onboarding, battery health verification sources, Compare, Wishlist/Cart, Sell/Exchange workflow, and Help & Support.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'The user question or website topic.' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
] as const;

export interface ToolExecutionOutcome {
  output: Record<string, unknown>;
  phones?: PhoneListing[];
  comparison?: ShoppingComparisonData | null;
  resaleEstimate?: PreliminaryResaleEstimate;
  orderStatuses?: OrderStatusSummary[];
  requiresAuth?: boolean;
  actionRoute?: ShoppingActionRoute;
  pendingConfirmation?: ChatToolConfirmation;
}

function getActiveCatalog(catalog?: PhoneListing[]): PhoneListing[] {
  if (catalog && catalog.length > 0) return catalog;
  return catalogStore.listAvailable();
}

export function executeAiTool(
  name: string,
  args: Record<string, unknown>,
  user: AiUserContext | null,
  catalog?: PhoneListing[]
): ToolExecutionOutcome {
  const activeCatalog = getActiveCatalog(catalog);

  if (name === 'search_phones') {
    const query = typeof args.query === 'string' ? args.query : '';
    const brand = typeof args.brand === 'string' ? args.brand : undefined;
    const listingType =
      args.listingType === 'new' || args.listingType === 'used' || args.listingType === 'refurbished'
        ? args.listingType
        : undefined;
    const minPriceMinor =
      typeof args.minPriceInr === 'number' && Number.isFinite(args.minPriceInr) && args.minPriceInr > 0
        ? Math.round(args.minPriceInr * 100)
        : undefined;
    const maxPriceMinor =
      typeof args.maxPriceInr === 'number' && Number.isFinite(args.maxPriceInr) && args.maxPriceInr > 0
        ? Math.round(args.maxPriceInr * 100)
        : undefined;
    const minStorageGb =
      typeof args.minStorageGb === 'number' && Number.isFinite(args.minStorageGb) && args.minStorageGb > 0
        ? Math.round(args.minStorageGb)
        : undefined;
    const minRamGb =
      typeof args.minRamGb === 'number' && Number.isFinite(args.minRamGb) && args.minRamGb > 0
        ? Math.round(args.minRamGb)
        : undefined;
    const requirement =
      args.requirement === 'camera' ||
      args.requirement === 'gaming' ||
      args.requirement === 'battery' ||
      args.requirement === 'compact' ||
      args.requirement === 'value' ||
      args.requirement === '5g' ||
      args.requirement === 'storage'
        ? (args.requirement as ShoppingRequirement)
        : undefined;
    const limit =
      typeof args.limit === 'number' && Number.isInteger(args.limit)
        ? Math.max(1, Math.min(6, args.limit))
        : 4;

    let filtered = filterAndSortPhones(activeCatalog, {
      q: query || undefined,
      brand,
      listingType,
      minPriceMinor,
      maxPriceMinor,
    });

    if (minStorageGb !== undefined) {
      filtered = filtered.filter((p) => p.storageGb >= minStorageGb);
    }
    if (minRamGb !== undefined) {
      filtered = filtered.filter((p) => p.ramGb >= minRamGb);
    }

    const ranked = requirement ? rankPhonesByRequirement(filtered, requirement) : filtered;
    const matched = ranked.slice(0, limit);

    return {
      phones: matched,
      output: {
        count: matched.length,
        isMockData: matched.some((p) => p.isMockData || p.isDemo),
        phones: matched.map((p) => ({
          id: p.id,
          title: p.title,
          brand: p.brand,
          model: p.model,
          price: formatMoney(p.price),
          listingType: p.listingType,
          condition: p.conditionGrade,
          ramGb: p.ramGb,
          storageGb: p.storageGb,
          stockQty: p.stockQty,
          batteryHealthPct: p.battery.healthPct,
          batterySource: p.battery.source,
          warranty: p.warranty.summary,
          seller: p.seller.displayName,
          sellerVerified: p.seller.isVerified,
        })),
      },
    };
  }

  if (name === 'compare_phones') {
    const rawIds = Array.isArray(args.phoneIds)
      ? args.phoneIds.filter((id): id is string => typeof id === 'string')
      : [];
    const query = typeof args.query === 'string' ? args.query : '';

    let selected: PhoneListing[] = [];
    if (rawIds.length > 0) {
      selected = rawIds
        .map((id) => activeCatalog.find((p) => p.id === id))
        .filter((p): p is PhoneListing => Boolean(p));
    }
    if (selected.length < 2 && query.trim()) {
      const mentioned = findMentionedPhones(query, activeCatalog);
      for (const m of mentioned) {
        if (!selected.some((s) => s.id === m.id)) selected.push(m);
        if (selected.length >= 4) break;
      }
    }
    if (selected.length < 2) {
      for (const fallback of activeCatalog) {
        if (!selected.some((s) => s.id === fallback.id)) selected.push(fallback);
        if (selected.length >= Math.min(2, activeCatalog.length)) break;
      }
    }

    const comparison = buildPhoneComparison(selected);
    if (!comparison) {
      return {
        phones: selected,
        comparison: null,
        output: {
          ok: false,
          message: 'Need at least two active listings to build a side-by-side comparison.',
        },
      };
    }

    return {
      phones: selected.slice(0, 4),
      comparison,
      output: {
        ok: true,
        comparedCount: comparison.phones.length,
        comparison,
      },
    };
  }

  if (name === 'estimate_resale_price') {
    const query = typeof args.query === 'string' ? args.query : '';
    const condition =
      args.condition === 'new' || args.condition === 'used' || args.condition === 'refurbished'
        ? args.condition
        : 'used';
    const actionRoute = args.intent === 'exchange' ? 'exchange' : 'sell';

    const estimate = estimatePreliminaryResalePrice({
      phones: activeCatalog,
      query,
      condition,
      actionRoute,
    });

    return {
      resaleEstimate: estimate,
      output: {
        ...estimate,
        lowFormatted:
          estimate.lowMinor !== null
            ? formatMoney({ amountMinor: estimate.lowMinor, currency: 'INR' })
            : null,
        highFormatted:
          estimate.highMinor !== null
            ? formatMoney({ amountMinor: estimate.highMinor, currency: 'INR' })
            : null,
      },
    };
  }

  if (name === 'check_delivery_pin') {
    const postalCode = String(args.postalCode ?? '').trim();
    const isFormatValid = validateIndianPinCode(postalCode);
    return {
      output: {
        postalCode,
        isFormatValid,
        serviceable: isFormatValid ? null : false,
        status: 'TBD',
        note: isFormatValid
          ? POLICIES_TBD.deliverySlaAndFees.label
          : 'Enter a valid 6-digit Indian PIN code.',
      },
    };
  }

  if (name === 'get_my_orders') {
    if (!user) {
      return {
        requiresAuth: true,
        output: {
          authenticated: false,
          message: 'Please sign in to view your orders.',
        },
      };
    }
    const orders = ordersStore.listOrdersByUser(user.userId).slice(0, 5);
    const summaries: OrderStatusSummary[] = orders.map((o) => ({
      orderNumber: o.orderNumber,
      status: o.status,
      totalLabel: formatMoney(o.total),
      itemCount: o.items.length,
      createdAt: o.createdAt,
    }));
    return {
      orderStatuses: summaries,
      requiresAuth: false,
      output: {
        authenticated: true,
        count: summaries.length,
        orders: summaries.map((o) => ({
          orderNumber: o.orderNumber,
          status: o.status,
          total: o.totalLabel,
          itemCount: o.itemCount,
          createdAt: o.createdAt,
        })),
      },
    };
  }

  if (name === 'get_policy_status') {
    const topic = String(args.topic ?? '');
    if (topic === 'payment') {
      return {
        output: {
          topic: 'payment',
          status: 'TBD',
          referenceId: 'payment_methods',
          note: 'Live payment gateway options (UPI/cards/netbanking/EMI) are TBD before launch. Never share card numbers, CVV, OTP, or UPI PIN in chat.',
        },
      };
    }
    const map: Record<string, { label: string; referenceId: string }> = {
      returns: POLICIES_TBD.returnWindowHours,
      warranty: POLICIES_TBD.warrantyPolicy,
      delivery: POLICIES_TBD.deliverySlaAndFees,
      sell_estimate: POLICIES_TBD.sellPriceEstimateFormula,
      exchange: POLICIES_TBD.exchangeInspectionPolicy,
      reservations: POLICIES_TBD.reservationAmountMinor,
      fees: POLICIES_TBD.marketplaceFees,
      support: POLICIES_TBD.supportHoursAndChannels,
    };
    const policy = map[topic];
    return {
      output: policy
        ? { topic, status: 'TBD', referenceId: policy.referenceId, note: policy.label }
        : { topic, status: 'TBD', note: 'Policy details are marked TBD until confirmed.' },
    };
  }

  if (name === 'propose_add_to_wishlist') {
    if (!user) {
      return {
        requiresAuth: true,
        output: { ok: false, error: 'Please sign in before saving phones to your wishlist.' },
      };
    }
    const phoneId = String(args.phoneId ?? '').trim();
    const record = catalogStore.getById(phoneId);
    if (!record || record.phone.status !== 'available') {
      return { output: { ok: false, error: 'Available phone listing not found.' } };
    }
    const pending = aiConfirmationStore.create({
      ownerUserId: user.userId,
      toolName: 'add_to_wishlist',
      actionType: 'add_to_wishlist',
      summary: `Add ${record.phone.title} to your wishlist`,
      details: {
        Phone: record.phone.title,
        Price: formatMoney(record.phone.price),
      },
      payload: { phoneId },
    });
    return {
      pendingConfirmation: pending.confirmation,
      output: {
        ok: true,
        awaitingUserConfirmation: true,
        confirmationId: pending.confirmation.confirmationId,
      },
    };
  }

  if (name === 'propose_add_to_cart') {
    if (!user) {
      return {
        requiresAuth: true,
        output: { ok: false, error: 'Please sign in before adding phones to your cart.' },
      };
    }
    const phoneId = String(args.phoneId ?? '').trim();
    const quantity =
      typeof args.quantity === 'number' && Number.isInteger(args.quantity)
        ? Math.max(1, Math.min(5, args.quantity))
        : 1;
    const record = catalogStore.getById(phoneId);
    if (!record || record.phone.status !== 'available') {
      return { output: { ok: false, error: 'Available phone listing not found.' } };
    }
    if (record.phone.stockQty < quantity) {
      return { output: { ok: false, error: 'Requested quantity exceeds available stock.' } };
    }
    const pending = aiConfirmationStore.create({
      ownerUserId: user.userId,
      toolName: 'add_to_cart',
      actionType: 'add_to_cart',
      summary: `Add ${record.phone.title} (qty ${quantity}) to your cart`,
      details: {
        Phone: record.phone.title,
        Quantity: String(quantity),
        UnitPrice: formatMoney(record.phone.price),
      },
      payload: { phoneId, quantity },
    });
    return {
      pendingConfirmation: pending.confirmation,
      output: {
        ok: true,
        awaitingUserConfirmation: true,
        confirmationId: pending.confirmation.confirmationId,
      },
    };
  }

  if (name === 'propose_create_support_ticket') {
    if (!user) {
      return {
        requiresAuth: true,
        output: { ok: false, error: 'Please sign in before opening a support ticket.' },
      };
    }
    const subject = String(args.subject ?? '').trim().slice(0, 200);
    const message = typeof args.message === 'string' ? args.message.trim().slice(0, 2000) : '';
    if (subject.length < 4) {
      return {
        output: { ok: false, error: 'Support ticket subject must be at least 4 characters.' },
      };
    }
    const pending = aiConfirmationStore.create({
      ownerUserId: user.userId,
      toolName: 'create_support_ticket',
      actionType: 'create_support_ticket',
      summary: `Open support ticket: ${subject}`,
      details: {
        Subject: subject,
        Note: message || 'No additional message',
      },
      payload: { subject, message },
    });
    return {
      pendingConfirmation: pending.confirmation,
      output: {
        ok: true,
        awaitingUserConfirmation: true,
        confirmationId: pending.confirmation.confirmationId,
      },
    };
  }

  if (name === 'get_website_info') {
    const query = typeof args.query === 'string' ? args.query : '';
    const matched = lookupWebsiteInfo(query);
    if (!matched) {
      return {
        actionRoute: { route: 'support', label: 'Explore Help & Support' },
        output: {
          found: false,
          fallbackMessage: UNKNOWN_WEBSITE_INFO_REPLY,
          availableTopics: WEBSITE_TOPICS.map((t) => t.title),
        },
      };
    }
    return {
      actionRoute: matched.actionRoute,
      output: {
        found: true,
        topic: matched.title,
        answer: matched.answer,
        recommendedPage: matched.actionRoute,
      },
    };
  }

  return { output: { error: `Unknown tool: ${name}` } };
}

export function executeConfirmedAction(
  record: PendingConfirmationInternal,
  actor: AiUserContext,
  requestId: string
): { summary: string; result: Record<string, unknown> } {
  if (record.actionType === 'add_to_wishlist') {
    const phoneId = String(record.payload.phoneId);
    const listing = catalogStore.getById(phoneId);
    if (!listing || listing.phone.status !== 'available') {
      throw new Error('Phone is no longer available.');
    }
    const item = ordersStore.addToWishlist(actor.userId, phoneId);
    auditStore.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'ai_confirmed:add_to_wishlist',
      resourceType: 'wishlist',
      resourceId: item.id,
      outcome: 'success',
      requestId,
    });
    return {
      summary: `Saved ${listing.phone.title} to your wishlist.`,
      result: { wishlistItem: item },
    };
  }

  if (record.actionType === 'add_to_cart') {
    const phoneId = String(record.payload.phoneId);
    const quantity = Number(record.payload.quantity ?? 1);
    const listing = catalogStore.getById(phoneId);
    if (!listing || listing.phone.status !== 'available' || listing.phone.stockQty < quantity) {
      throw new Error('Phone is no longer available in the requested quantity.');
    }
    const item = ordersStore.upsertCartItem(actor.userId, phoneId, quantity);
    auditStore.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'ai_confirmed:add_to_cart',
      resourceType: 'cart',
      resourceId: item.id,
      outcome: 'success',
      requestId,
    });
    return {
      summary: `Added ${listing.phone.title} (qty ${quantity}) to your cart.`,
      result: { cartItem: item },
    };
  }

  const subject = String(record.payload.subject);
  const message = String(record.payload.message ?? '');
  const ticket = postSaleStore.createTicket({
    userId: actor.userId,
    senderRole: actor.role,
    orderId: null,
    subject,
    message: message || undefined,
  });
  auditStore.record({
    actorId: actor.userId,
    actorRole: actor.role,
    action: 'ai_confirmed:create_support_ticket',
    resourceType: 'support_ticket',
    resourceId: ticket.id,
    outcome: 'success',
    requestId,
  });
  return {
    summary: `Support ticket opened (${ticket.id}).`,
    result: { ticket },
  };
}
