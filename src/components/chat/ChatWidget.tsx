import {
  ArrowRight,
  ArrowUp,
  Headset,
  Lock,
  Maximize2,
  Minimize2,
  Package,
  RotateCcw,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import {
  AI_DISCLOSURE_NOTICE,
  AI_DISCLOSURE_SUBTITLE,
  AI_DISCLOSURE_TITLE,
  CHAT_STARTER_PROMPTS,
  detectSensitiveChatInput,
} from '../../config/chatbotUi.ts';
import type { RouteId } from '../../config/navigation.ts';
import { formatMoney } from '../../config/regions.ts';
import type {
  OrderStatusSummary,
  PreliminaryResaleEstimate,
  ShoppingActionRoute,
  ShoppingComparisonData,
  ShoppingLanguagePreference,
} from '../../lib/shoppingAssistant.ts';
import type { ChatMessage, ChatToolConfirmation, Order, PhoneListing } from '../../types/domain.ts';
import { Button } from '../ui/Button.tsx';
import { Notice } from '../ui/Notice.tsx';
import { ChatPhoneCard } from './ChatPhoneCard.tsx';

export interface UiChatMessage extends ChatMessage {
  phones?: PhoneListing[];
  comparison?: ShoppingComparisonData | null;
  resaleEstimate?: PreliminaryResaleEstimate | null;
  orderStatuses?: OrderStatusSummary[] | null;
  requiresAuth?: boolean;
  actionRoute?: ShoppingActionRoute | null;
  followUps?: string[];
  notice?: string | null;
}

interface ChatWidgetProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (route: RouteId) => void;
  onOpenPhone?: (phoneId: string) => void;
  authToken?: string | null;
  /** Public active storefront listings (live Firestore or demo mode). */
  phones?: PhoneListing[];
  /** Whether a customer is signed in (Firebase Google auth or session). */
  isAuthenticated?: boolean;
  /** Strictly owner-scoped orders for the signed-in user ONLY. Empty for guests. */
  userOrders?: Order[];
  catalogSource?: 'firestore' | 'mock';
}

interface CachedReplyPayload {
  message: {
    id: string;
    content: string;
    phones?: PhoneListing[];
    comparison?: ShoppingComparisonData | null;
    resaleEstimate?: PreliminaryResaleEstimate | null;
    orderStatuses?: OrderStatusSummary[] | null;
    requiresAuth?: boolean;
    actionRoute?: ShoppingActionRoute | null;
    followUps?: string[];
    pendingConfirmation?: ChatToolConfirmation;
    citations?: ChatMessage['citations'];
    createdAt: string;
  };
  provider?: string;
  model?: string | null;
  notice?: string | null;
}

const LANGUAGE_OPTIONS: ReadonlyArray<{ id: ShoppingLanguagePreference; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'en', label: 'EN' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'hinglish', label: 'Hinglish' },
];

function isOrderTrackingQuery(text: string): boolean {
  return (
    /\b(order|orders|track|tracking|shipment|shipping status|delivery status|mera order|order kahan|order status)\b/i.test(
      text
    ) || /(ऑर्डर|ट्रैक|डिलीवरी स्टेटस)/i.test(text)
  );
}

/**
 * Architectural Mobix AI Shopping Assistant wired to /api/v1/ai/chat.
 * Supports English, Hindi, and Hinglish; grounded product cards; side-by-side comparisons;
 * preliminary non-guaranteed resale/exchange estimates; authenticated order tracking;
 * sensitive-input blocking; citations; and Confirm/Cancel action cards.
 */
export function ChatWidget({
  open,
  onClose,
  onNavigate,
  onOpenPhone,
  authToken,
  phones = [],
  isAuthenticated = false,
  userOrders = [],
  catalogSource = 'mock',
}: ChatWidgetProps) {
  const [messages, setMessages] = useState<UiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [languagePref, setLanguagePref] = useState<ShoppingLanguagePreference>('auto');
  const [expanded, setExpanded] = useState(false);
  const [sensitiveWarning, setSensitiveWarning] = useState<string[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string | null>(null);
  const [retryCountdown, setRetryCountdown] = useState<number | null>(null);
  const [providerLabel, setProviderLabel] = useState('Mobix AI Assistant');
  const [pendingConfirmations, setPendingConfirmations] = useState<
    Record<string, ChatToolConfirmation['status']>
  >({});

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const clientCacheRef = useRef<Map<string, CachedReplyPayload>>(new Map());

  useEffect(() => {
    if (retryCountdown === null || retryCountdown <= 0) return;
    const timer = setInterval(() => {
      setRetryCountdown((prev) => (prev && prev > 1 ? prev - 1 : null));
    }, 1000);
    return () => clearInterval(timer);
  }, [retryCountdown]);

  useEffect(() => {
    if (!open) {
      abortControllerRef.current?.abort();
      return;
    }
    inputRef.current?.focus();
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      abortControllerRef.current?.abort();
    };
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [messages, isLoading, open]);

  if (!open) return null;

  const formatProviderLabel = (provider?: string, model?: string | null): string =>
    provider === 'gemini'
      ? `Gemini · ${model ?? 'gemini-3.5-flash-lite'}`
      : provider === 'openai'
        ? `OpenAI · ${model ?? 'Responses API'}`
        : 'Mobix Live Tools';

  const submitPrompt = async (rawText: string) => {
    if (isLoading) return;
    const trimmed = rawText.trim();
    if (!trimmed) return;

    const check = detectSensitiveChatInput(trimmed);
    if (check.blocked) {
      setSensitiveWarning(check.reasons);
      return;
    }

    setSensitiveWarning(null);
    setErrorText(null);
    setLastPrompt(trimmed);

    const userMsg: UiChatMessage = {
      id: `usr_${Date.now()}`,
      sessionId: 'live_session',
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg].slice(-6).map((m) => ({
      role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      content: m.content.slice(0, 600),
    }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    // Authenticated client-side order tracking for Firebase signed-in shoppers:
    // uses ONLY owner-scoped `userOrders` already verified by Firestore rules.
    if (isAuthenticated && isOrderTrackingQuery(trimmed)) {
      const summaries: OrderStatusSummary[] = userOrders.slice(0, 5).map((o) => ({
        orderNumber: o.orderNumber,
        status: o.status,
        totalLabel: formatMoney(o.total),
        itemCount: o.items.length,
        createdAt: o.createdAt,
      }));
      setMessages((prev) => [
        ...prev,
        {
          id: `ord_${Date.now()}`,
          sessionId: 'live_session',
          role: 'assistant',
          content:
            summaries.length === 0
              ? languagePref === 'hi'
                ? 'आपके साइन-इन खाते में अभी कोई ऑर्डर नहीं मिला।'
                : languagePref === 'hinglish'
                  ? 'Aapke signed-in account mein abhi koi order nahi mila.'
                  : 'I checked your signed-in account and found no orders yet. Browse phones to place your first order.'
              : languagePref === 'hi'
                ? `आपके खाते में ${summaries.length} हालिया ऑर्डर मिले। विवरण नीचे देखें।`
                : languagePref === 'hinglish'
                  ? `Aapke account mein ${summaries.length} recent order(s) mile. Details neeche hain.`
                  : `Here are the ${summaries.length} most recent order(s) on your signed-in account.`,
          orderStatuses: summaries,
          requiresAuth: false,
          actionRoute:
            summaries.length > 0
              ? { route: 'orders', label: 'Open Orders page' }
              : { route: 'browse', label: 'Browse phones' },
          notice: 'Retrieved privately from your authenticated Mobix account.',
          createdAt: new Date().toISOString(),
        },
      ]);
      return;
    }

    const priorTurnsKey = messages
      .slice(-4)
      .map((m) => `${m.role}:${m.content.slice(0, 48)}`)
      .join('|');
    const cacheKey = `${languagePref}:${isAuthenticated ? 'auth' : 'guest'}:${phones.length}:${priorTurnsKey}:${trimmed.toLowerCase()}`;
    const cached = clientCacheRef.current.get(cacheKey);
    if (cached) {
      const replyMsg = cached.message;
      setProviderLabel(formatProviderLabel(cached.provider, cached.model));
      setMessages((prev) => [
        ...prev,
        {
          id: `cached_${Date.now()}`,
          sessionId: 'live_session',
          role: 'assistant',
          content: replyMsg.content,
          phones: replyMsg.phones,
          comparison: replyMsg.comparison,
          resaleEstimate: replyMsg.resaleEstimate,
          orderStatuses: replyMsg.orderStatuses,
          requiresAuth: replyMsg.requiresAuth,
          actionRoute: replyMsg.actionRoute,
          followUps: replyMsg.followUps,
          pendingConfirmation: replyMsg.pendingConfirmation,
          citations: replyMsg.citations,
          notice: cached.notice ? `${cached.notice} (cached)` : '(cached)',
          createdAt: new Date().toISOString(),
        },
      ]);
      return;
    }

    setIsLoading(true);
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30_000);

    try {
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (authToken) headers.authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/v1/ai/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: trimmed,
          language: languagePref,
          history: nextHistory,
        }),
        signal: controller.signal,
      });

      const body = (await res.json()) as {
        message?: string | CachedReplyPayload['message'];
        code?: string;
        details?: { retryAfter?: number };
        provider?: 'gemini' | 'openai' | 'live_tools_fallback';
        model?: string | null;
        notice?: string | null;
      };

      if (res.status === 429 || body.code === 'TOO_MANY_REQUESTS') {
        const headerRetry = res.headers.get('Retry-After');
        const retrySec =
          (headerRetry ? parseInt(headerRetry, 10) : 0) || body.details?.retryAfter || 15;
        setRetryCountdown(retrySec);
        setErrorText(
          `AI rate limit reached. Please wait ${retrySec} seconds before retrying.`
        );
        return;
      }

      if (!res.ok || !body.message || typeof body.message === 'string') {
        setErrorText(
          typeof body.message === 'string'
            ? body.message
            : body.code === 'SENSITIVE_INPUT_BLOCKED'
              ? 'Sensitive input blocked. Do not include passwords, OTPs, or card details.'
              : 'The AI assistant is temporarily busy. Please wait a moment and retry.'
        );
        return;
      }

      const replyMsg = body.message;
      setRetryCountdown(null);
      setProviderLabel(formatProviderLabel(body.provider, body.model));

      if (body.provider === 'gemini' || body.provider === 'openai') {
        clientCacheRef.current.set(cacheKey, {
          message: replyMsg,
          provider: body.provider,
          model: body.model,
          notice: body.notice,
        });
      }

      setMessages((prev) => [
        ...prev,
        {
          id: replyMsg.id,
          sessionId: 'live_session',
          role: 'assistant',
          content: replyMsg.content,
          phones: replyMsg.phones,
          comparison: replyMsg.comparison,
          resaleEstimate: replyMsg.resaleEstimate,
          orderStatuses: replyMsg.orderStatuses,
          requiresAuth: replyMsg.requiresAuth,
          actionRoute: replyMsg.actionRoute,
          followUps: replyMsg.followUps,
          pendingConfirmation: replyMsg.pendingConfirmation,
          citations: replyMsg.citations,
          notice: body.notice ?? null,
          createdAt: replyMsg.createdAt,
        },
      ]);
    } catch (err: unknown) {
      if ((err as Error)?.name === 'AbortError') {
        if (timedOut) {
          setErrorText('The AI assistant took too long to respond. Please retry your question.');
        }
        return;
      }
      setErrorText('Could not reach the AI assistant right now. Please try again.');
    } finally {
      window.clearTimeout(timeoutId);
      setIsLoading(false);
    }
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitPrompt(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitPrompt(input);
    }
  };

  const handleConfirmDecision = async (
    confirmationId: string,
    decision: 'confirmed' | 'cancelled'
  ) => {
    try {
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (authToken) headers.authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/v1/ai/confirm', {
        method: 'POST',
        headers,
        body: JSON.stringify({ confirmationId, decision }),
      });

      const body = (await res.json()) as {
        confirmation?: ChatToolConfirmation;
        summary?: string;
        message?: string;
      };

      if (!res.ok) {
        setErrorText(body.message ?? 'Please sign in to confirm or cancel actions.');
        return;
      }

      setPendingConfirmations((prev) => ({
        ...prev,
        [confirmationId]: body.confirmation?.status ?? decision,
      }));
      if (body.summary) {
        setMessages((prev) => [
          ...prev,
          {
            id: `cfm_res_${Date.now()}`,
            sessionId: 'live_session',
            role: 'assistant',
            content: body.summary!,
            createdAt: new Date().toISOString(),
          },
        ]);
      }
    } catch {
      setErrorText('Could not update that action right now. Please try again.');
    }
  };

  const handleReset = () => {
    abortControllerRef.current?.abort();
    setMessages([]);
    setInput('');
    setSensitiveWarning(null);
    setErrorText(null);
    setLastPrompt(null);
    setRetryCountdown(null);
    inputRef.current?.focus();
  };

  const handleOpenRoute = (route: RouteId) => {
    onClose();
    onNavigate(route);
  };

  const handleSelectPhone = (phoneId: string) => {
    if (!onOpenPhone) return;
    onClose();
    onOpenPhone(phoneId);
  };

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="mobix-chat-title"
      className={`mobix-chat-pop fixed bottom-4 right-4 left-4 sm:left-auto z-40 flex flex-col max-h-[85vh] rounded-2xl bg-white/80 dark:bg-[#0B1A24]/82 backdrop-blur-2xl border border-[#0C1E28]/14 dark:border-white/14 shadow-2xl overflow-hidden ${
        expanded ? 'sm:w-[560px]' : 'sm:w-[420px]'
      }`}
    >
      <header className="flex items-center justify-between gap-2 bg-white/75 dark:bg-[#08151E]/75 text-[#0C1E28] dark:text-[#F4F8FB] px-4 py-3 border-b border-[#0C1E28]/10 dark:border-white/10 shrink-0">
        <div className="min-w-0">
          <h2 id="mobix-chat-title" className="text-sm font-semibold truncate text-[#0C1E28] dark:text-[#F4F8FB]">
            {AI_DISCLOSURE_TITLE}
          </h2>
          <p className="text-xs text-[#456272] dark:text-[#A9C0CD] truncate">{AI_DISCLOSURE_SUBTITLE}</p>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-label={expanded ? 'Compact chat window' : 'Expand chat window'}
            className="hidden sm:inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-[#F4F8FB] hover:bg-[#0C1E28]/6 dark:hover:bg-white/10 cursor-pointer"
          >
            {expanded ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleReset}
              aria-label="Start new chat"
              className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-[#F4F8FB] hover:bg-[#0C1E28]/6 dark:hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI assistant"
            className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-[#F4F8FB] hover:bg-[#0C1E28]/6 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="border-b border-[#0C1E28]/10 dark:border-white/10 bg-white/55 dark:bg-[#08151E]/55 px-4 py-2 space-y-2 shrink-0">
        <p className="text-[11px] text-[#456272] dark:text-[#A9C0CD] leading-relaxed">{AI_DISCLOSURE_NOTICE}</p>
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="inline-flex items-center gap-1" role="group" aria-label="Response language">
            <span className="text-[#456272] dark:text-[#A9C0CD] mr-1">Language:</span>
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLanguagePref(opt.id)}
                className={`min-h-8 px-2 rounded-lg font-medium cursor-pointer transition-colors ${
                  languagePref === opt.id
                    ? 'bg-[#0C1E28] text-white dark:bg-[#F5B700] dark:text-[#0B1820] font-bold'
                    : 'bg-white/70 dark:bg-[#0B1A24]/60 text-[#1F3A47] dark:text-[#DCE8EF] border border-[#0C1E28]/12 dark:border-white/12 hover:border-[#B47A00] dark:hover:border-[#F5B700]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <span className="text-[#456272] dark:text-[#A9C0CD] tabular-nums hidden sm:inline">
            {phones.length} live · {catalogSource === 'firestore' ? 'Synced' : 'Sample'}
          </span>
        </div>
      </div>

      <div
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        className="flex-1 overflow-y-auto px-4 py-4 space-y-4 min-h-[260px] bg-white/40 dark:bg-[#06121A]/45"
      >
        {messages.length === 0 ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                How can I help you shop, sell, or exchange today?
              </p>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD] leading-relaxed">
                Ask in English, हिन्दी, or Hinglish. Every listing, price, and policy comes directly
                from live Mobix data.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CHAT_STARTER_PROMPTS.map((starter) => (
                <button
                  key={starter.id}
                  type="button"
                  onClick={() => {
                    if (starter.id === 'human-support') {
                      handleOpenRoute('support');
                      return;
                    }
                    void submitPrompt(starter.prompt);
                  }}
                  className="min-h-12 w-full text-left rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#0B1A24]/60 px-3 py-2.5 text-xs text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#B47A00] dark:hover:border-[#F5B700] hover:bg-white/90 dark:hover:bg-[#0E2230]/75 transition-colors duration-150 cursor-pointer"
                >
                  <span className="font-semibold block">{starter.label}</span>
                  <span className="text-[11px] text-[#456272] dark:text-[#A9C0CD] block truncate mt-0.5">
                    {starter.prompt}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const confirmation = msg.pendingConfirmation;
            const confirmStatus = confirmation
              ? (pendingConfirmations[confirmation.confirmationId] ?? confirmation.status)
              : null;

            return (
              <div
                key={msg.id}
                className={`mobix-msg-in flex flex-col gap-2 ${isUser ? 'items-end' : 'items-start'}`}
              >
                <span className="text-[11px] font-medium text-[#456272] dark:text-[#A9C0CD]">
                  {isUser ? 'You' : 'AI assistant'}
                </span>
                <div
                  className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                    isUser
                      ? 'bg-[#0C1E28] text-white dark:bg-[#2563EB] dark:text-white'
                      : 'bg-white/80 dark:bg-[#0B1A24]/70 text-[#0C1E28] dark:text-[#F4F8FB] border border-[#0C1E28]/12 dark:border-white/12'
                  }`}
                >
                  {msg.content}
                </div>

                {/* Real product cards */}
                {msg.phones && msg.phones.length > 0 && (
                  <div className="w-full space-y-2 pt-0.5">
                    {msg.phones.map((phone) => (
                      <ChatPhoneCard
                        key={phone.id}
                        phone={phone}
                        onSelect={onOpenPhone ? handleSelectPhone : undefined}
                      />
                    ))}
                  </div>
                )}

                {/* Grounded side-by-side comparison table */}
                {msg.comparison && msg.comparison.phones.length >= 2 && (
                  <div className="w-full rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#0B1A24]/65 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="bg-[#0C1E28]/6 dark:bg-[#08151E]/75 border-b border-[#0C1E28]/10 dark:border-white/10">
                            <th className="py-2 px-2.5 font-semibold text-[#456272] dark:text-[#A9C0CD] whitespace-nowrap">
                              Spec
                            </th>
                            {msg.comparison.phones.map((p) => (
                              <th
                                key={p.id}
                                className="py-2 px-2.5 font-semibold text-[#0C1E28] dark:text-[#F4F8FB] min-w-[115px]"
                              >
                                {onOpenPhone ? (
                                  <button
                                    type="button"
                                    onClick={() => handleSelectPhone(p.id)}
                                    className="text-left hover:text-[#A36900] dark:hover:text-[#F5B700] underline-offset-2 hover:underline cursor-pointer"
                                  >
                                    {p.title}
                                  </button>
                                ) : (
                                  p.title
                                )}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {msg.comparison.rows.map((row) => (
                            <tr key={row.label} className="border-b border-[#0C1E28]/10 dark:border-white/10 last:border-b-0">
                              <td className="py-1.5 px-2.5 text-[#456272] dark:text-[#A9C0CD] font-medium whitespace-nowrap">
                                {row.label}
                              </td>
                              {row.values.map((val, idx) => (
                                <td
                                  key={`${row.label}-${idx}`}
                                  className="py-1.5 px-2.5 text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums"
                                >
                                  {val}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="px-2.5 py-2 text-[11px] text-[#456272] dark:text-[#A9C0CD] bg-[#0C1E28]/5 dark:bg-[#08151E]/60 border-t border-[#0C1E28]/10 dark:border-white/10">
                      {msg.comparison.disclaimer}
                    </p>
                  </div>
                )}

                {/* Preliminary non-guaranteed resale / exchange estimate card */}
                {msg.resaleEstimate && (
                  <div className="w-full rounded-xl border border-[#B47A00]/45 dark:border-[#F5B700]/40 bg-[#F5B700]/14 dark:bg-[#F5B700]/12 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[#A36900] dark:text-[#F5B700]">
                        Preliminary Estimate · Not Guaranteed
                      </span>
                      <span className="text-[11px] text-[#1F3A47] dark:text-[#DCE8EF] capitalize">
                        {msg.resaleEstimate.actionRoute}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                      {msg.resaleEstimate.queryLabel} ({msg.resaleEstimate.conditionLabel})
                    </p>
                    {msg.resaleEstimate.lowMinor !== null &&
                    msg.resaleEstimate.highMinor !== null ? (
                      <p className="text-base font-bold font-mono tabular-nums text-[#A36900] dark:text-[#F5B700]">
                        {formatMoney({ amountMinor: msg.resaleEstimate.lowMinor, currency: 'INR' })}{' '}
                        –{' '}
                        {formatMoney({ amountMinor: msg.resaleEstimate.highMinor, currency: 'INR' })}
                      </p>
                    ) : (
                      <p className="text-xs font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                        No matching comparable listings available yet.
                      </p>
                    )}
                    {msg.resaleEstimate.comparableTitles.length > 0 && (
                      <p className="text-[11px] text-[#456272] dark:text-[#A9C0CD]">
                        Based on {msg.resaleEstimate.comparableCount} active listing(s):{' '}
                        {msg.resaleEstimate.comparableTitles.join(', ')}.
                      </p>
                    )}
                    <p className="text-[11px] text-[#1F3A47] dark:text-[#DCE8EF] leading-snug">
                      {msg.resaleEstimate.disclaimer}
                    </p>
                  </div>
                )}

                {/* Authenticated Order Tracking Card */}
                {msg.requiresAuth && (
                  <div className="w-full rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#0B1A24]/65 p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Lock className="h-4 w-4 text-[#A36900] dark:text-[#F5B700] shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">Sign in required</p>
                        <p className="text-[11px] text-[#456272] dark:text-[#A9C0CD]">
                          Private order status is visible only after authentication.
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="primary"
                      className="px-3 py-2 text-xs shrink-0"
                      onClick={() => handleOpenRoute('auth')}
                    >
                      Sign in
                    </Button>
                  </div>
                )}

                {msg.orderStatuses && msg.orderStatuses.length > 0 && (
                  <div className="w-full rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#0B1A24]/65 divide-y divide-[#0C1E28]/10 dark:divide-white/10 overflow-hidden">
                    {msg.orderStatuses.map((ord) => (
                      <div
                        key={ord.orderNumber}
                        className="p-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Package className="h-4 w-4 text-[#456272] dark:text-[#A9C0CD] shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB] font-mono tabular-nums truncate">
                              {ord.orderNumber}
                            </p>
                            <p className="text-[11px] text-[#456272] dark:text-[#A9C0CD] capitalize">
                              {ord.status.replace(/_/g, ' ')} · {ord.itemCount} item(s)
                            </p>
                          </div>
                        </div>
                        <span className="font-semibold font-mono tabular-nums text-[#A36900] dark:text-[#F5B700] shrink-0">
                          {ord.totalLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {msg.citations && msg.citations.length > 0 && (
                  <div className="max-w-[90%] space-y-1 pt-0.5 text-xs text-[#456272] dark:text-[#A9C0CD]">
                    <span className="font-medium text-[#0C1E28] dark:text-[#F4F8FB]">Sources: </span>
                    {msg.citations.map((cite, idx) => (
                      <span key={`${cite.sourcePath}-${idx}`}>
                        {idx > 0 && <span aria-hidden="true"> · </span>}
                        <span>{cite.documentTitle}</span>
                      </span>
                    ))}
                  </div>
                )}

                {confirmation && (
                  <div className="w-full rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#0B1A24]/65 p-3 space-y-2.5">
                    <p className="text-xs font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                      Confirmation required: {confirmation.summary}
                    </p>
                    <dl className="space-y-1 text-xs text-[#314E5E] dark:text-[#C8DCE6]">
                      {Object.entries(confirmation.details).map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-2">
                          <dt className="text-[#456272] dark:text-[#A9C0CD]">{k}</dt>
                          <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB] text-right">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    {confirmStatus === 'pending' ? (
                      <div className="flex gap-2">
                        <Button
                          variant="primary"
                          className="flex-1 px-3 py-2 text-xs"
                          onClick={() =>
                            handleConfirmDecision(confirmation.confirmationId, 'confirmed')
                          }
                        >
                          Confirm
                        </Button>
                        <Button
                          variant="secondary"
                          className="flex-1 px-3 py-2 text-xs"
                          onClick={() =>
                            handleConfirmDecision(confirmation.confirmationId, 'cancelled')
                          }
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <p className="text-xs font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                        Action {confirmStatus}.
                      </p>
                    )}
                  </div>
                )}

                {msg.notice && (
                  <p className="max-w-[92%] text-[11px] text-[#456272] dark:text-[#A9C0CD] leading-snug">
                    {msg.notice}
                  </p>
                )}

                {msg.actionRoute && (
                  <button
                    type="button"
                    onClick={() => handleOpenRoute(msg.actionRoute!.route)}
                    className="min-h-10 inline-flex items-center gap-1 text-xs font-semibold text-[#A36900] dark:text-[#F5B700] hover:underline underline-offset-4 cursor-pointer"
                  >
                    <span>{msg.actionRoute.label}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}

                {msg.followUps && msg.followUps.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {msg.followUps.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => void submitPrompt(f)}
                        className="min-h-9 px-2.5 py-1.5 rounded-lg border border-[#0C1E28]/14 dark:border-white/14 bg-white/75 dark:bg-[#0B1A24]/60 text-[11px] font-medium text-[#1F3A47] dark:text-[#DCE8EF] hover:border-[#B47A00] dark:hover:border-[#F5B700] hover:text-[#0C1E28] dark:hover:text-[#F4F8FB] cursor-pointer transition-colors text-left"
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}

        {isLoading && (
          <div className="mobix-msg-in flex items-center gap-2 text-xs text-[#456272] dark:text-[#A9C0CD]" role="status">
            <span className="inline-flex items-center gap-1 bg-white/75 dark:bg-[#0B1A24]/65 border border-[#0C1E28]/12 dark:border-white/12 rounded-lg px-3 py-2">
              <span className="mobix-dot h-1.5 w-1.5 rounded-full bg-[#A36900] dark:bg-[#F5B700]" />
              <span className="mobix-dot mobix-dot-2 h-1.5 w-1.5 rounded-full bg-[#A36900] dark:bg-[#F5B700]" />
              <span className="mobix-dot mobix-dot-3 h-1.5 w-1.5 rounded-full bg-[#A36900] dark:bg-[#F5B700]" />
            </span>
            <span>Checking live listings…</span>
          </div>
        )}

        {errorText && (
          <Notice tone="error" title="Could not send message">
            <div className="space-y-2">
              <p>{errorText}</p>
              {lastPrompt && (
                <button
                  type="button"
                  disabled={isLoading || (retryCountdown !== null && retryCountdown > 0)}
                  onClick={() => void submitPrompt(lastPrompt)}
                  className="text-xs font-semibold text-[#A36900] dark:text-[#F5B700] hover:underline disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed cursor-pointer"
                >
                  {retryCountdown !== null && retryCountdown > 0
                    ? `Retry available in ${retryCountdown}s`
                    : 'Retry message now'}
                </button>
              )}
            </div>
          </Notice>
        )}

        <div ref={scrollEndRef} />
      </div>

      <div className="border-t border-[#0C1E28]/10 dark:border-white/10 bg-white/70 dark:bg-[#08151E]/70 p-3 space-y-2 shrink-0">
        {sensitiveWarning && (
          <Notice tone="error" title="Sensitive details blocked">
            <p className="text-xs">
              {sensitiveWarning.join(' · ')}. Remove OTPs, passwords, PINs, or card numbers before
              sending.
            </p>
          </Notice>
        )}

        <form onSubmit={handleFormSubmit} className="flex items-end gap-2">
          <div className="flex-1">
            <label htmlFor="mobix-chat-input" className="sr-only">
              Message Mobix AI Shopping Assistant
            </label>
            <textarea
              id="mobix-chat-input"
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(event) => {
                setInput(event.target.value);
                if (sensitiveWarning) setSensitiveWarning(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Ask in English, हिन्दी, or Hinglish…"
              className="w-full min-h-12 max-h-28 resize-none rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/80 dark:bg-[#08151E]/60 px-3.5 py-3 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#66808E] dark:placeholder:text-[#86A1B0] focus:outline-none focus:border-[#B47A00] dark:focus:border-[#F5B700]"
            />
          </div>
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            aria-label="Send message"
            className="min-h-12 min-w-12 inline-flex items-center justify-center rounded-xl bg-[#0C1E28] text-white dark:bg-[#F5B700] dark:text-[#0B1820] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity duration-150 cursor-pointer shrink-0"
          >
            <ArrowUp className="h-5 w-5" aria-hidden="true" />
          </button>
        </form>

        <div className="flex items-center justify-between gap-2 text-xs text-[#456272] dark:text-[#A9C0CD]">
          <button
            type="button"
            onClick={() => handleOpenRoute('support')}
            className="min-h-10 inline-flex items-center gap-1.5 font-medium text-[#0C1E28] dark:text-[#F4F8FB] hover:text-[#A36900] dark:hover:text-[#F5B700] cursor-pointer whitespace-nowrap"
          >
            <Headset className="h-3.5 w-3.5" aria-hidden="true" />
            Talk to customer service
          </button>
          <span className="text-[11px] text-[#456272] dark:text-[#A9C0CD] truncate">{providerLabel}</span>
        </div>
      </div>
    </section>
  );
}
