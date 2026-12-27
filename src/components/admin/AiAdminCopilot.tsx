import {
  AlertCircle,
  Download,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { escapeCsvCell } from '../../lib/biAnalytics.ts';
import {
  COPILOT_SUGGESTED_QUESTIONS,
  type CopilotChartSpec,
  type CopilotContextPayload,
  type CopilotConversationSummary,
  type CopilotDataSource,
  type CopilotMessageRecord,
} from '../../lib/copilotTypes.ts';
import {
  appendCopilotMessage,
  createCopilotConversation,
  deleteCopilotConversation,
  listCopilotConversations,
  loadCopilotMessages,
  prepareCopilotContext,
  sendCopilotChatRequest,
} from '../../services/copilotService.ts';
import { useTheme } from '../../hooks/useTheme.tsx';
import { Button, Notice } from '../ui/index.ts';

interface AiAdminCopilotProps {
  onNotify: (msg: string) => void;
}

function formatAxisValue(val: number, unit: CopilotChartSpec['valueUnit']): string {
  if (!Number.isFinite(val)) return '0';
  if (unit === 'inr') {
    if (Math.abs(val) >= 100_000) return `₹${(val / 100_000).toFixed(1)}L`;
    if (Math.abs(val) >= 1_000) return `₹${(val / 1_000).toFixed(0)}k`;
    return `₹${Math.round(val)}`;
  }
  if (unit === 'pct') return `${val}%`;
  return String(Math.round(val));
}

function formatTooltipValue(val: number, unit: CopilotChartSpec['valueUnit']): string {
  if (!Number.isFinite(val)) return '0';
  if (unit === 'inr') return `₹${Math.round(val).toLocaleString('en-IN')}`;
  if (unit === 'pct') return `${val.toFixed(1)}%`;
  return Math.round(val).toLocaleString('en-IN');
}

function CopilotChartBlock({ chart, isDemoPreview }: { chart: CopilotChartSpec; isDemoPreview: boolean }) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [viewMode, setViewMode] = useState<'auto' | 'bar' | 'line'>('auto');

  const effectiveType = viewMode === 'auto' ? chart.type : viewMode;
  const gridStroke = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(12,30,40,0.10)';
  const tickFill = isDark ? '#A9C0CD' : '#456272';
  const legendColor = isDark ? '#C8DCE6' : '#314E5E';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0B1A24' : 'rgba(255,255,255,0.95)',
    borderColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(12,30,40,0.14)',
    color: isDark ? '#F4F8FB' : '#0C1E28',
    borderRadius: '10px',
    fontSize: '12px',
  };

  const handleExportChartCsv = () => {
    const keys = [chart.xKey, ...chart.series.map((s) => s.key)];
    const headerLabels = [chart.xKey, ...chart.series.map((s) => s.label)];
    const rows = [
      isDemoPreview ? `${chart.title} [DEMO SAMPLE PREVIEW]` : chart.title,
      headerLabels.map((h) => escapeCsvCell(h)).join(','),
      ...chart.data.map((row) => keys.map((k) => escapeCsvCell(row[k] ?? '')).join(',')),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mobix-copilot-chart${isDemoPreview ? '-demo-preview' : ''}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-xs font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{chart.title}</p>
          <p className="text-[11px] text-[#456272] dark:text-[#A9C0CD]">
            {chart.subtitle}
            {isDemoPreview ? ' · Sample preview data' : ''}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex items-center rounded-lg border border-[#0C1E28]/12 dark:border-white/12 bg-white/60 dark:bg-[#0B1A24]/55 p-0.5">
            {(['auto', 'bar', 'line'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={viewMode === mode}
                onClick={() => setViewMode(mode)}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer transition-colors ${
                  viewMode === mode
                    ? 'bg-[#0C1E28] text-white dark:bg-[#F5B700] dark:text-[#0B1820]'
                    : 'text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-[#F4F8FB]'
                }`}
              >
                {mode === 'auto' ? 'Default' : mode}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleExportChartCsv}
            aria-label="Export chart data as CSV"
            className="inline-flex items-center gap-1 min-h-8 px-2.5 rounded-lg border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#0B1A24]/55 text-[11px] font-semibold text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#B47A00] dark:hover:border-[#F5B700] cursor-pointer transition-colors"
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {effectiveType === 'bar' ? (
            <BarChart data={chart.data} margin={{ top: 6, right: 8, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis dataKey={chart.xKey} tick={{ fontSize: 11, fill: tickFill }} />
              <YAxis
                tick={{ fontSize: 11, fill: tickFill }}
                tickFormatter={(v) => formatAxisValue(Number(v), chart.valueUnit)}
                width={56}
              />
              <Tooltip
                formatter={(value, name) => [
                  formatTooltipValue(Number(value), chart.valueUnit),
                  String(name),
                ]}
                contentStyle={tooltipStyle}
              />
              <Legend wrapperStyle={{ fontSize: '11px', color: legendColor }} />
              {chart.series.map((s) => (
                <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color === '#111111' ? '#F5B700' : s.color} radius={[4, 4, 0, 0]} />
              ))}
            </BarChart>
          ) : effectiveType === 'line' ? (
            <LineChart data={chart.data} margin={{ top: 6, right: 8, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis dataKey={chart.xKey} tick={{ fontSize: 11, fill: tickFill }} />
              <YAxis
                tick={{ fontSize: 11, fill: tickFill }}
                tickFormatter={(v) => formatAxisValue(Number(v), chart.valueUnit)}
                width={56}
              />
              <Tooltip
                formatter={(value, name) => [
                  formatTooltipValue(Number(value), chart.valueUnit),
                  String(name),
                ]}
                contentStyle={tooltipStyle}
              />
              <Legend wrapperStyle={{ fontSize: '11px', color: legendColor }} />
              {chart.series.map((s) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color === '#111111' ? '#F5B700' : s.color}
                  strokeWidth={2}
                  dot={{ r: 2.5 }}
                />
              ))}
            </LineChart>
          ) : effectiveType === 'area' ? (
            <AreaChart data={chart.data} margin={{ top: 6, right: 8, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis dataKey={chart.xKey} tick={{ fontSize: 11, fill: tickFill }} />
              <YAxis
                tick={{ fontSize: 11, fill: tickFill }}
                tickFormatter={(v) => formatAxisValue(Number(v), chart.valueUnit)}
                width={56}
              />
              <Tooltip
                formatter={(value, name) => [
                  formatTooltipValue(Number(value), chart.valueUnit),
                  String(name),
                ]}
                contentStyle={tooltipStyle}
              />
              <Legend wrapperStyle={{ fontSize: '11px', color: legendColor }} />
              {chart.series.map((s) => {
                const c = s.color === '#111111' ? '#F5B700' : s.color;
                return (
                  <Area
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stroke={c}
                    fill={c}
                    fillOpacity={0.16}
                  />
                );
              })}
            </AreaChart>
          ) : (
            <ComposedChart data={chart.data} margin={{ top: 6, right: 8, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis dataKey={chart.xKey} tick={{ fontSize: 11, fill: tickFill }} />
              <YAxis
                tick={{ fontSize: 11, fill: tickFill }}
                tickFormatter={(v) => formatAxisValue(Number(v), chart.valueUnit)}
                width={56}
              />
              <Tooltip
                formatter={(value, name) => [
                  formatTooltipValue(Number(value), chart.valueUnit),
                  String(name),
                ]}
                contentStyle={tooltipStyle}
              />
              <Legend wrapperStyle={{ fontSize: '11px', color: legendColor }} />
              {chart.series.map((s) => {
                const c = s.color === '#111111' ? '#F5B700' : s.color;
                return s.kind === 'line' ? (
                  <Line
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stroke={c}
                    strokeWidth={2}
                    dot={{ r: 2 }}
                  />
                ) : (
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.label}
                    fill={c}
                    radius={[4, 4, 0, 0]}
                  />
                );
              })}
            </ComposedChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/**
 * AI Admin Copilot — Admin-only read-only analytics assistant wired to the
 * shared BI analytics engine, Express backend routes, and Firestore conversation history.
 */
export function AiAdminCopilot({ onNotify }: AiAdminCopilotProps) {
  const [dataSource, setDataSource] = useState<CopilotDataSource>('firestore');
  const isDemoPreview = dataSource === 'demo_preview';

  const [conversations, setConversations] = useState<CopilotConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<CopilotMessageRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingContext, setLoadingContext] = useState(false);

  const [contextWarnings, setContextWarnings] = useState<string[]>([]);
  const [cachedContext, setCachedContext] = useState<{
    source: CopilotDataSource;
    context: CopilotContextPayload | null;
    commissionRatePct: number | null;
    costPerOrderMinor: number | null;
    fixedCostMinor: number | null;
  } | null>(null);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastQuestion, setLastQuestion] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, sending]);

  const loadConversations = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const list = await listCopilotConversations();
      setConversations(list);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const refreshContext = useCallback(
    async (source: CopilotDataSource) => {
      setLoadingContext(true);
      setContextWarnings([]);
      try {
        const prepared = await prepareCopilotContext(source);
        setCachedContext({
          source,
          context: prepared.context,
          commissionRatePct: prepared.commissionRatePct,
          costPerOrderMinor: prepared.costPerOrderMinor,
          fixedCostMinor: prepared.fixedCostMinor,
        });
        setContextWarnings(prepared.warnings);
        return prepared;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load analytics context.';
        setContextWarnings([msg]);
        return null;
      } finally {
        setLoadingContext(false);
      }
    },
    []
  );

  useEffect(() => {
    void refreshContext(dataSource);
  }, [dataSource, refreshContext]);

  const handleStartNewChat = () => {
    abortRef.current?.abort();
    setSending(false);
    setActiveConvId(null);
    setMessages([]);
    setErrorMsg(null);
    setLastQuestion(null);
  };

  const handleSwitchSource = (next: CopilotDataSource) => {
    if (next === dataSource) return;
    handleStartNewChat();
    setDataSource(next);
  };

  const handleSelectConversation = async (conv: CopilotConversationSummary) => {
    abortRef.current?.abort();
    setSending(false);
    setErrorMsg(null);
    setActiveConvId(conv.id);
    if (conv.dataSource !== dataSource) {
      setDataSource(conv.dataSource);
    }
    try {
      const loaded = await loadCopilotMessages(conv.id);
      setMessages(loaded);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load conversation messages.');
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    try {
      await deleteCopilotConversation(convId);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) {
        handleStartNewChat();
      }
      onNotify('Deleted Copilot conversation.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete conversation.');
    }
  };

  const submitQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || sending) return;

    setInput('');
    setErrorMsg(null);
    setLastQuestion(question);
    setSending(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const userMsg: CopilotMessageRecord = {
      id: `msg_${Date.now()}_u`,
      role: 'user',
      content: question,
      actualFacts: [],
      predictions: [],
      recommendations: [],
      chart: null,
      followUps: [],
      toolsUsed: [],
      provider: 'user',
      notice: null,
      createdAt: new Date().toISOString(),
    };

    const priorHistory = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg]);

    try {
      const prepared =
        cachedContext && cachedContext.source === dataSource
          ? cachedContext
          : await refreshContext(dataSource);
      if (!prepared) {
        throw new Error('Could not load marketplace analytics data for this query.');
      }

      const response = await sendCopilotChatRequest({
        question,
        dataSource,
        history: priorHistory,
        context: prepared.context,
        commissionRatePct: prepared.commissionRatePct,
        costPerOrderMinor: prepared.costPerOrderMinor,
        fixedCostMinor: prepared.fixedCostMinor,
        signal: controller.signal,
      });

      const assistantMsg: CopilotMessageRecord = {
        id: `msg_${Date.now()}_a`,
        role: 'assistant',
        content: response.answer,
        actualFacts: response.actualFacts,
        predictions: response.predictions,
        recommendations: response.recommendations,
        chart: response.chart,
        followUps: response.followUps,
        toolsUsed: response.toolsUsed,
        provider: response.provider,
        notice: response.notice,
        createdAt: response.generatedAt,
      };

      setMessages((prev) => [...prev, assistantMsg]);

      // Persist live conversations only — Demo Preview strictly stays in memory!
      if (!isDemoPreview) {
        try {
          let targetConvId = activeConvId;
          let countBase = messages.length;
          if (!targetConvId) {
            const created = await createCopilotConversation({
              title: question.slice(0, 72),
              dataSource: dataSource === 'server_api' ? 'server_api' : 'firestore',
            });
            targetConvId = created.id;
            countBase = 0;
            setActiveConvId(created.id);
            setConversations((prev) => [created, ...prev]);
          }
          await appendCopilotMessage({
            conversationId: targetConvId,
            message: userMsg,
            nextMessageCount: countBase + 1,
          });
          await appendCopilotMessage({
            conversationId: targetConvId,
            message: assistantMsg,
            nextMessageCount: countBase + 2,
          });
          setConversations((prev) =>
            prev.map((c) =>
              c.id === targetConvId
                ? { ...c, messageCount: countBase + 2, updatedAt: new Date().toISOString() }
                : c
            )
          );
        } catch (persistErr) {
          console.warn('[Copilot] Failed to save conversation turn:', persistErr);
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'Unable to reach AI Admin Copilot.';
      setErrorMsg(msg);
      // Remove optimistic user message only if retry wants a clean slate, or keep for clarity:
      setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(input);
  };

  const contextSummaryLine = useMemo(() => {
    const m = cachedContext?.context?.monthly;
    if (dataSource === 'server_api') {
      return 'Reading live Express backend stores (read-only)';
    }
    if (!m) return 'Loading marketplace snapshot...';
    const gmv = `₹${Math.round(m.financials.gmvInr).toLocaleString('en-IN')}`;
    return `${m.label}: ${gmv} GMV · ${m.counts.confirmedOrders} confirmed orders · ${m.counts.activeListings} active real listings`;
  }, [cachedContext, dataSource]);

  return (
    <div className="space-y-4">
      {isDemoPreview && (
        <Notice tone="warning" title="DEMO PREVIEW ACTIVE — Sample Data Only">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              Answers and charts below use isolated in-memory sample smartphone marketplace data so
              you can try the Copilot on an empty store. Real Firestore records are untouched and
              preview chats are not saved to Firestore.
            </span>
            <Button
              variant="secondary"
              onClick={() => handleSwitchSource('firestore')}
              className="min-h-10 px-3 text-xs whitespace-nowrap"
            >
              Switch back to Live Data
            </Button>
          </div>
        </Notice>
      )}

      {contextWarnings.length > 0 && (
        <Notice tone="info" title="Analytics read notice">
          {contextWarnings.join(' · ')}
        </Notice>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-4 items-stretch">
        {/* Left Rail: History & Data Source */}
        <aside className="rounded-2xl mobix-panel-specular p-4 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Conversations</h2>
            <button
              type="button"
              onClick={handleStartNewChat}
              className="inline-flex items-center gap-1 min-h-9 px-2.5 rounded-lg bg-[#0C1E28] text-white dark:bg-[#F5B700] dark:text-[#0B1820] text-xs font-bold hover:opacity-90 cursor-pointer whitespace-nowrap transition-opacity"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Chat</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="copilot-source" className="block text-[11px] font-medium text-[#456272] dark:text-[#A9C0CD]">
              Data Source
            </label>
            <select
              id="copilot-source"
              value={dataSource}
              onChange={(e) => handleSwitchSource(e.target.value as CopilotDataSource)}
              className="w-full min-h-10 rounded-lg border border-[#0C1E28]/14 dark:border-white/14 bg-white/75 dark:bg-[#08151E]/55 px-2.5 text-xs font-medium text-[#0C1E28] dark:text-[#F4F8FB] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
            >
              <option value="firestore">Cloud Firestore (Live)</option>
              <option value="server_api">Express Server API (Live)</option>
              <option value="demo_preview">Demo Preview (Sample)</option>
            </select>
            <button
              type="button"
              onClick={() => void refreshContext(dataSource)}
              disabled={loadingContext}
              className="w-full inline-flex items-center justify-center gap-1.5 min-h-9 rounded-lg border border-[#0C1E28]/12 dark:border-white/12 bg-white/60 dark:bg-[#0B1A24]/55 text-xs font-medium text-[#1F3A47] dark:text-[#DCE8EF] hover:border-[#B47A00] dark:hover:border-[#F5B700] cursor-pointer disabled:opacity-50 transition-colors"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingContext ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh Data</span>
            </button>
          </div>

          <div className="border-t border-[#0C1E28]/10 dark:border-white/10 pt-3 flex-1 min-h-[160px] space-y-1 overflow-y-auto max-h-[420px]">
            {loadingHistory ? (
              <div className="space-y-2">
                <div className="h-9 rounded-lg bg-[#0C1E28]/8 dark:bg-white/10" />
                <div className="h-9 rounded-lg bg-[#0C1E28]/8 dark:bg-white/10" />
              </div>
            ) : conversations.length === 0 ? (
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD] py-2">
                No saved live conversations yet. Ask a question to start a thread.
              </p>
            ) : (
              conversations.map((conv) => {
                const active = conv.id === activeConvId;
                return (
                  <div
                    key={conv.id}
                    className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 border transition-colors ${
                      active
                        ? 'bg-sky-500/15 border-sky-600/40 dark:bg-[#1D2B42]/80 dark:border-[#3B82F6]'
                        : 'bg-transparent border-transparent hover:bg-[#0C1E28]/5 dark:hover:bg-white/8'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void handleSelectConversation(conv)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-[#0C1E28] dark:text-[#F4F8FB] truncate">{conv.title}</p>
                      <p className="text-[11px] text-[#456272] dark:text-[#A9C0CD] font-mono tabular-nums">
                        {conv.messageCount} msgs · {conv.dataSource === 'server_api' ? 'API' : 'Live'}
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete conversation ${conv.title}`}
                      onClick={() => void handleDeleteConversation(conv.id)}
                      className="p-1.5 rounded text-[#456272] dark:text-[#A9C0CD] hover:text-rose-600 dark:hover:text-[#F87171] cursor-pointer shrink-0 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Main Chat Workspace */}
        <section className="rounded-2xl mobix-panel-specular flex flex-col min-h-[580px] max-h-[780px] overflow-hidden">
          {/* Header */}
          <div className="px-5 py-4 border-b border-[#0C1E28]/10 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/60 dark:bg-[#0B1A24]/60 backdrop-blur-xl">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">AI Admin Copilot</h2>
              </div>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                Read-only analytics tools · Actual records separated from estimates · Admin only
              </p>
            </div>
            <p className="text-[11px] font-mono text-[#456272] dark:text-[#A9C0CD] tabular-nums sm:text-right">
              {contextSummaryLine}
            </p>
          </div>

          {/* Messages Thread */}
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 bg-white/35 dark:bg-[#06121A]/40">
            {messages.length === 0 ? (
              <div className="max-w-2xl mx-auto py-4 space-y-5">
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                    Ask anything about your marketplace
                  </h3>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD] leading-relaxed">
                    Every answer queries read-only analytics derived from your selected data source,
                    generates interactive charts when helpful, and clearly distinguishes verified
                    actual data from predictions or estimates.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {COPILOT_SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void submitQuestion(q)}
                      disabled={sending}
                      className="text-left rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/70 dark:bg-[#0B1A24]/55 px-3.5 py-2.5 text-xs font-medium text-[#1F3A47] dark:text-[#DCE8EF] hover:border-[#B47A00] dark:hover:border-[#F5B700] hover:text-[#0C1E28] dark:hover:text-[#F4F8FB] cursor-pointer transition-colors disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                {!isDemoPreview &&
                  cachedContext?.context?.monthly.isEmpty && (
                    <div className="rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/70 dark:bg-[#0B1A24]/55 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                        Your live store has no confirmed orders this month yet. Want to try sample
                        questions and graphs first?
                      </p>
                      <Button
                        variant="secondary"
                        onClick={() => handleSwitchSource('demo_preview')}
                        className="min-h-10 px-3 text-xs whitespace-nowrap shrink-0"
                      >
                        Try Demo Preview
                      </Button>
                    </div>
                  )}
              </div>
            ) : (
              messages.map((msg) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[82%] rounded-2xl bg-[#0C1E28] text-white dark:bg-[#F5B700] dark:text-[#0B1820] font-medium px-4 py-2.5 text-sm leading-relaxed">
                      {msg.content}
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="max-w-3xl space-y-3">
                    <div className="rounded-2xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#0B1A24]/65 backdrop-blur-xl p-4 space-y-4">
                      {msg.notice && (
                        <div className="flex items-start gap-2 rounded-lg bg-[#F5B700]/14 dark:bg-[#F5B700]/12 border border-[#B47A00]/35 dark:border-[#F5B700]/35 px-3 py-2 text-xs text-[#6B4500] dark:text-[#FDE68A]">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
                          <span>{msg.notice}</span>
                        </div>
                      )}

                      <p className="text-sm text-[#0C1E28] dark:text-[#F4F8FB] leading-relaxed">{msg.content}</p>

                      {msg.actualFacts.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-[#0C1E28]/10 dark:border-white/10">
                          <p className="text-xs font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                            Actual Data (from database)
                          </p>
                          <ul className="space-y-1 text-xs text-[#314E5E] dark:text-[#C8DCE6] font-mono tabular-nums">
                            {msg.actualFacts.map((fact, idx) => (
                              <li key={idx}>• {fact}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {msg.predictions.length > 0 && (
                        <div className="rounded-xl bg-sky-500/8 dark:bg-[#08151E]/60 border border-[#0C1E28]/12 dark:border-white/12 p-3 space-y-1.5">
                          <p className="text-xs font-bold text-sky-700 dark:text-[#93C5FD]">
                            Predictions & Estimates (not actual recorded revenue)
                          </p>
                          <ul className="space-y-1 text-xs text-[#314E5E] dark:text-[#C8DCE6]">
                            {msg.predictions.map((pred, idx) => (
                              <li key={idx}>• {pred}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {msg.chart && (
                        <CopilotChartBlock chart={msg.chart} isDemoPreview={isDemoPreview} />
                      )}

                      {msg.recommendations.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-[#0C1E28]/10 dark:border-white/10">
                          <p className="text-xs font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                            Recommended Next Actions
                          </p>
                          <div className="space-y-1.5">
                            {msg.recommendations.map((rec, idx) => (
                              <div key={idx} className="text-xs text-[#314E5E] dark:text-[#C8DCE6]">
                                <span
                                  className={`font-semibold ${
                                    rec.priority === 'high'
                                      ? 'text-rose-600 dark:text-[#F87171]'
                                      : rec.priority === 'medium'
                                        ? 'text-[#A36900] dark:text-[#F5B700]'
                                        : 'text-[#456272] dark:text-[#A9C0CD]'
                                  }`}
                                >
                                  {rec.priority === 'high'
                                    ? 'High priority'
                                    : rec.priority === 'medium'
                                      ? 'Medium priority'
                                      : 'Low priority'}
                                </span>
                                {' · '}
                                <strong className="text-[#0C1E28] dark:text-[#F4F8FB]">{rec.action}:</strong>{' '}
                                {rec.rationale}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#0C1E28]/10 dark:border-white/10 text-[11px] font-mono text-[#456272] dark:text-[#A9C0CD]">
                        <span>
                          {msg.provider === 'gemini' ? 'Gemini AI' : 'Verified read-only tools'}
                          {msg.toolsUsed.length > 0 ? ` · Tools: ${msg.toolsUsed.join(', ')}` : ''}
                        </span>
                        <span className="tabular-nums">
                          {new Date(msg.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    </div>

                    {msg.followUps.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.followUps.map((f) => (
                          <button
                            key={f}
                            type="button"
                            disabled={sending}
                            onClick={() => void submitQuestion(f)}
                            className="rounded-lg border border-[#0C1E28]/12 dark:border-white/12 bg-white/70 dark:bg-[#0B1A24]/55 px-3 py-1.5 text-xs font-medium text-[#314E5E] dark:text-[#C8DCE6] hover:border-[#B47A00] dark:hover:border-[#F5B700] hover:text-[#0C1E28] dark:hover:text-[#F4F8FB] cursor-pointer disabled:opacity-50 transition-colors"
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              )
            )}

            {sending && (
              <div className="max-w-md rounded-2xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/70 dark:bg-[#0B1A24]/55 p-4 space-y-2">
                <div className="h-3 w-2/3 rounded bg-[#0C1E28]/12 dark:bg-white/15" />
                <div className="h-3 w-1/2 rounded bg-[#0C1E28]/8 dark:bg-white/10" />
                <p className="text-[11px] font-mono text-[#456272] dark:text-[#A9C0CD]">
                  Running read-only analytics tools...
                </p>
              </div>
            )}

            {errorMsg && (
              <div className="max-w-2xl rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-700 dark:text-[#FCA5A5]">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-[#F87171]" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
                {lastQuestion && (
                  <button
                    type="button"
                    onClick={() => void submitQuestion(lastQuestion)}
                    className="min-h-8 px-3 rounded-lg bg-white/80 dark:bg-[#0B1A24]/70 border border-rose-500/40 text-rose-700 dark:text-[#FCA5A5] font-semibold cursor-pointer hover:bg-rose-500/15 transition-colors"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            <div ref={threadEndRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={handleSubmit}
            className="px-4 py-3 border-t border-[#0C1E28]/10 dark:border-white/10 bg-white/60 dark:bg-[#0B1A24]/60 backdrop-blur-xl flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={500}
              placeholder="Ask about revenue, brands, sellers, pending orders, or comparisons..."
              aria-label="Ask AI Admin Copilot"
              className="flex-1 min-h-11 rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/80 dark:bg-[#08151E]/60 px-3.5 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#66808E] dark:placeholder:text-[#86A1B0] focus:outline-none focus:border-[#B47A00] dark:focus:border-[#F5B700]"
            />
            {sending ? (
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  setSending(false);
                }}
                className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl border border-[#0C1E28]/16 dark:border-white/16 bg-white/75 dark:bg-[#0B1A24]/70 text-xs font-semibold text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#B47A00] dark:hover:border-[#F5B700] cursor-pointer whitespace-nowrap transition-colors"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl bg-[#0C1E28] text-white dark:bg-[#F5B700] dark:text-[#0B1820] text-xs font-bold hover:opacity-90 cursor-pointer disabled:opacity-40 whitespace-nowrap transition-opacity"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Send</span>
              </button>
            )}
          </form>
        </section>
      </div>
    </div>
  );
}
