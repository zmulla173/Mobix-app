import crypto from 'node:crypto';
import type { ReturnRequest, Review, SupportTicket } from '../../../src/types/domain.ts';

export interface SupportTicketRecord extends SupportTicket {
  messages: Array<{
    senderId: string;
    senderRole: string;
    body: string;
    createdAt: string;
  }>;
}

/**
 * In-memory post-sale store for returns, verified reviews, and support tickets (Stages 9-12).
 * Stage 13 migrates this to PostgreSQL.
 */
export class PostSaleStore {
  private readonly returns = new Map<string, ReturnRequest>();
  private readonly reviews = new Map<string, Review>();
  private readonly tickets = new Map<string, SupportTicketRecord>();

  clear(): void {
    this.returns.clear();
    this.reviews.clear();
    this.tickets.clear();
  }

  // --- Returns ---
  findActiveReturnByOrder(orderId: string): ReturnRequest | null {
    for (const item of this.returns.values()) {
      if (item.orderId === orderId && item.status !== 'rejected') {
        return item;
      }
    }
    return null;
  }

  createReturn(input: { orderId: string; userId: string; reason: string }): ReturnRequest {
    const record: ReturnRequest = {
      id: `ret_${crypto.randomUUID()}`,
      orderId: input.orderId,
      userId: input.userId,
      reason: input.reason,
      status: 'requested',
      requestedAt: new Date().toISOString(),
      resolvedAt: null,
      resolutionNote: null,
    };
    this.returns.set(record.id, record);
    return record;
  }

  listReturnsByUser(userId: string): ReturnRequest[] {
    return Array.from(this.returns.values())
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  }

  listAllReturns(): ReturnRequest[] {
    return Array.from(this.returns.values()).sort((a, b) =>
      b.requestedAt.localeCompare(a.requestedAt)
    );
  }

  // --- Reviews ---
  hasReviewForOrderPhone(userId: string, orderId: string, phoneId: string): boolean {
    for (const rev of this.reviews.values()) {
      if (rev.userId === userId && rev.orderId === orderId && rev.phoneId === phoneId) {
        return true;
      }
    }
    return false;
  }

  createReview(input: {
    phoneId: string;
    orderId: string;
    userId: string;
    authorLabel: string;
    rating: 1 | 2 | 3 | 4 | 5;
    comment: string;
  }): Review {
    const record: Review = {
      id: `rev_${crypto.randomUUID()}`,
      phoneId: input.phoneId,
      orderId: input.orderId,
      userId: input.userId,
      authorLabel: input.authorLabel,
      rating: input.rating,
      comment: input.comment,
      isVerifiedPurchase: true,
      status: 'published',
      createdAt: new Date().toISOString(),
    };
    this.reviews.set(record.id, record);
    return record;
  }

  listPublishedReviews(phoneId?: string): Review[] {
    return Array.from(this.reviews.values())
      .filter((r) => r.status === 'published' && (!phoneId || r.phoneId === phoneId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  // --- Support tickets ---
  createTicket(input: {
    userId: string;
    senderRole: string;
    orderId: string | null;
    subject: string;
    message?: string;
  }): SupportTicketRecord {
    const now = new Date().toISOString();
    const record: SupportTicketRecord = {
      id: `tkt_${crypto.randomUUID()}`,
      userId: input.userId,
      orderId: input.orderId,
      subject: input.subject,
      status: 'open',
      assignedTo: null,
      createdAt: now,
      messages: input.message
        ? [{ senderId: input.userId, senderRole: input.senderRole, body: input.message, createdAt: now }]
        : [],
    };
    this.tickets.set(record.id, record);
    return record;
  }

  getTicket(id: string): SupportTicketRecord | null {
    return this.tickets.get(id) ?? null;
  }

  listTicketsByUser(userId: string): SupportTicketRecord[] {
    return Array.from(this.tickets.values())
      .filter((t) => t.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  listAllTickets(): SupportTicketRecord[] {
    return Array.from(this.tickets.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }
}

export const postSaleStore = new PostSaleStore();
