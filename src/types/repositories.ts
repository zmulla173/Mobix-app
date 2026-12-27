import type {
  ConditionGrade,
  ExchangeRequest,
  KnowledgeDocument,
  ListingType,
  Order,
  PaginatedResult,
  PhoneListing,
  ReturnRequest,
  Review,
  SellRequest,
  SupportTicket,
  UserProfile,
} from './domain.ts';

/**
 * Repository contracts decouple business logic and UI from storage.
 * Stages 3-12 use mock/in-memory adapters. Stage 13 swaps in PostgreSQL repositories.
 */

export interface PhoneQueryFilters {
  q?: string;
  brand?: string;
  listingType?: ListingType;
  condition?: ConditionGrade;
  minPriceMinor?: number;
  maxPriceMinor?: number;
  ramGb?: number;
  storageGb?: number;
  sort?: 'newest' | 'price_asc' | 'price_desc';
  page?: number;
  pageSize?: number;
}

export interface PhoneRepository {
  list(filters: PhoneQueryFilters): Promise<PaginatedResult<PhoneListing>>;
  getById(id: string): Promise<PhoneListing | null>;
  getBySlug(slug: string): Promise<PhoneListing | null>;
  getSuggestions(query: string): Promise<string[]>;
  save(listing: PhoneListing): Promise<PhoneListing>;
}

export interface UserRepository {
  findById(id: string): Promise<UserProfile | null>;
  findByEmail(email: string): Promise<UserProfile | null>;
  create(user: UserProfile): Promise<UserProfile>;
}

export interface OrderRepository {
  listByUser(userId: string): Promise<Order[]>;
  getById(id: string): Promise<Order | null>;
  create(order: Order): Promise<Order>;
  updateStatus(id: string, status: Order['status'], note: string): Promise<Order | null>;
}

export interface TradeInRepository {
  listSellRequests(sellerId?: string): Promise<SellRequest[]>;
  createSellRequest(req: SellRequest): Promise<SellRequest>;
  listExchangeRequests(userId?: string): Promise<ExchangeRequest[]>;
  createExchangeRequest(req: ExchangeRequest): Promise<ExchangeRequest>;
}

export interface PostSaleRepository {
  listReturns(orderId?: string): Promise<ReturnRequest[]>;
  createReturn(req: ReturnRequest): Promise<ReturnRequest>;
  listReviews(phoneId: string): Promise<Review[]>;
  listTickets(userId?: string): Promise<SupportTicket[]>;
  createTicket(ticket: SupportTicket): Promise<SupportTicket>;
}

export interface KnowledgeRepository {
  listDocuments(): Promise<KnowledgeDocument[]>;
  saveDocument(doc: KnowledgeDocument): Promise<KnowledgeDocument>;
}
