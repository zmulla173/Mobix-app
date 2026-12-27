import crypto from 'node:crypto';
import type { ExchangeRequest, ExchangeStatus, Money, SellRequest, SellRequestStatus } from '../../../src/types/domain.ts';

export interface ExchangeRecordInternal {
  exchange: ExchangeRequest;
  inspectionNote: string | null;
}

/**
 * In-memory trade-in (sell requests & exchanges) store for Stages 9-12.
 * Stage 13 migrates this to PostgreSQL.
 */
export class TradeInStore {
  private readonly sellRequests = new Map<string, SellRequest>();
  private readonly exchanges = new Map<string, ExchangeRecordInternal>();

  clear(): void {
    this.sellRequests.clear();
    this.exchanges.clear();
  }

  // --- Sell requests ---
  createSellRequest(
    input: Omit<SellRequest, 'id' | 'createdAt' | 'estimatedPrice' | 'status' | 'moderatorNote' | 'createdPhoneId'>
  ): SellRequest {
    const record: SellRequest = {
      ...input,
      id: `srq_${crypto.randomUUID()}`,
      estimatedPrice: null, // Valuation formula remains TBD-03.
      status: 'submitted',
      moderatorNote: null,
      createdPhoneId: null,
      createdAt: new Date().toISOString(),
    };
    this.sellRequests.set(record.id, record);
    return record;
  }

  getSellRequest(id: string): SellRequest | null {
    return this.sellRequests.get(id) ?? null;
  }

  listSellRequestsBySeller(sellerId: string): SellRequest[] {
    return Array.from(this.sellRequests.values())
      .filter((s) => s.sellerId === sellerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  listAllSellRequests(): SellRequest[] {
    return Array.from(this.sellRequests.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  decideSellRequest(
    id: string,
    status: Extract<SellRequestStatus, 'approved' | 'rejected' | 'inspection_required'>,
    note: string | null
  ): SellRequest | null {
    const existing = this.sellRequests.get(id);
    if (!existing) return null;
    const updated: SellRequest = {
      ...existing,
      status,
      moderatorNote: note,
    };
    this.sellRequests.set(id, updated);
    return updated;
  }

  // --- Exchanges ---
  createExchange(input: {
    userId: string;
    targetPhoneId: string | null;
    oldDeviceSummary: string;
    inspectionPartnerId?: string | null;
  }): ExchangeRecordInternal {
    const exchange: ExchangeRequest = {
      id: `exc_${crypto.randomUUID()}`,
      userId: input.userId,
      targetPhoneId: input.targetPhoneId,
      oldDeviceSummary: input.oldDeviceSummary,
      estimatedValue: null, // Formula remains TBD-03.
      inspectionPartnerId: input.inspectionPartnerId ?? null,
      finalOffer: null,
      status: 'estimated',
      createdAt: new Date().toISOString(),
    };
    const record: ExchangeRecordInternal = { exchange, inspectionNote: null };
    this.exchanges.set(exchange.id, record);
    return record;
  }

  getExchangeRecord(id: string): ExchangeRecordInternal | null {
    return this.exchanges.get(id) ?? null;
  }

  listExchangesByUser(userId: string): ExchangeRequest[] {
    return Array.from(this.exchanges.values())
      .filter((r) => r.exchange.userId === userId)
      .map((r) => r.exchange)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  listExchangesForInspector(inspectorId: string): ExchangeRequest[] {
    return Array.from(this.exchanges.values())
      .filter(
        (r) =>
          r.exchange.inspectionPartnerId === null ||
          r.exchange.inspectionPartnerId === inspectorId
      )
      .map((r) => r.exchange)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  listAllExchanges(): ExchangeRequest[] {
    return Array.from(this.exchanges.values())
      .map((r) => r.exchange)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  recordInspection(
    id: string,
    inspectorId: string,
    finalOffer: Money,
    note: string | null,
    nextStatus: Extract<ExchangeStatus, 'final_offer_sent' | 'inspected'> = 'final_offer_sent'
  ): ExchangeRecordInternal | null {
    const existing = this.exchanges.get(id);
    if (!existing) return null;
    const updated: ExchangeRecordInternal = {
      exchange: {
        ...existing.exchange,
        inspectionPartnerId: inspectorId,
        finalOffer,
        status: nextStatus,
      },
      inspectionNote: note,
    };
    this.exchanges.set(id, updated);
    return updated;
  }
}

export const tradeInStore = new TradeInStore();
