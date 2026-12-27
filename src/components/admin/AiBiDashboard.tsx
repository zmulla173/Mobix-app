import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Printer,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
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
import {
  buildDemoBiDataset,
  DEMO_BI_FINANCIAL_CONFIG,
} from '../../data/biDemoDataset.ts';
import {
  buildAnonymizedBiSnapshot,
  buildBiReportCsv,
  computeBiReport,
  DEFAULT_BI_FINANCIAL_CONFIG,
  resolveBiDateRange,
  type BiDataset,
  type BiDatePreset,
  type BiFinancialConfig,
  type BiReportMetrics,
  type BiSummaryCadence,
} from '../../lib/biAnalytics.ts';
import {
  deleteSavedBiReport,
  fetchServerBiMetrics,
  loadBiFinancialConfig,
  loadFirestoreBiDataset,
  listSavedBiReports,
  requestBiAiInsights,
  requestBiAiSummary,
  saveBiFinancialConfig,
  saveBiSummaryReport,
  type BiAiInsightsPayload,
  type BiAiSummaryPayload,
  type FirestoreBiLoadResult,
  type SavedBiReportRecord,
} from '../../services/biService.ts';
import { useTheme } from '../../hooks/useTheme.tsx';
import { Button, EmptyState, Notice } from '../ui/index.ts';

interface AiBiDashboardProps {
  onNotify: (msg: string) => void;
}

const DATE_PRESETS: ReadonlyArray<{ id: BiDatePreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'custom', label: 'Custom' },
];

const SUMMARY_CADENCES: ReadonlyArray<{ id: BiSummaryCadence; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
];

function formatInrMinor(minor: number): string {
  const major = minor / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: major % 1 === 0 ? 0 : 2,
  }).format(major);
}

function formatInrCompact(major: number): string {
  if (Math.abs(major) >= 10_000_000) return `₹${(major / 10_000_000).toFixed(1)}Cr`;
  if (Math.abs(major) >= 100_000) return `₹${(major / 100_000).toFixed(1)}L`;
  if (Math.abs(major) >= 1_000) return `₹${(major / 1_000).toFixed(0)}k`;
  return `₹${Math.round(major)}`;
}

function DeltaLabel({
  deltaPct,
  showComparison,
  invertGood = false,
}: {
  deltaPct: number | null;
  showComparison: boolean;
  invertGood?: boolean;
}) {
  if (!showComparison) return null;
  if (deltaPct === null) {
    return <span className="text-[11px] font-mono text-[#456272] dark:text-[#A9C0CD]">No prior baseline</span>;
  }
  const positive = deltaPct > 0;
  const zero = deltaPct === 0;
  const isGood = invertGood ? deltaPct < 0 : deltaPct > 0;
  const tone = zero
    ? 'text-[#456272] dark:text-[#A9C0CD]'
    : isGood
      ? 'text-emerald-700 dark:text-[#4ADE80]'
      : 'text-rose-600 dark:text-[#F87171]';
  return (
    <span className={`inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold tabular-nums ${tone}`}>
      {!zero &&
        (positive ? (
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
        ))}
      <span>
        {positive ? '+' : ''}
        {deltaPct.toFixed(1)}% vs prev
      </span>
    </span>
  );
}

function BiSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading business intelligence metrics">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/60 dark:bg-[#0B1A24]/55 p-5 animate-pulse"
          >
            <div className="h-3 w-24 rounded bg-[#0C1E28]/12 dark:bg-white/15" />
            <div className="mt-4 h-7 w-32 rounded bg-[#0C1E28]/8 dark:bg-white/10" />
            <div className="mt-3 h-3 w-20 rounded bg-[#0C1E28]/8 dark:bg-white/10" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="h-72 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/60 dark:bg-[#0B1A24]/55 animate-pulse" />
        <div className="h-72 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/60 dark:bg-[#0B1A24]/55 animate-pulse" />
      </div>
    </div>
  );
}

/**
 * Admin-only AI Business Intelligence Dashboard.
 * Reads real bounded Firestore collections (or optional Server API view),
 * separates GMV vs Revenue vs Refunds vs Profit, and invokes Gemini AI
 * only on explicit button click using anonymized aggregates.
 */
export function AiBiDashboard({ onNotify }: AiBiDashboardProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const gridStroke = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(12,30,40,0.10)';
  const tickFill = isDark ? '#A9C0CD' : '#456272';
  const categoryTickFill = isDark ? '#F4F8FB' : '#0C1E28';
  const legendColor = isDark ? '#C8DCE6' : '#314E5E';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0B1A24' : 'rgba(255,255,255,0.95)',
    borderRadius: '10px',
    border: isDark ? '1px solid rgba(255,255,255,0.16)' : '1px solid rgba(12,30,40,0.14)',
    color: isDark ? '#F4F8FB' : '#0C1E28',
    fontSize: '12px',
  };
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const monthAgoIso = useMemo(
    () => new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    []
  );

  const [dataSource, setDataSource] = useState<'firestore' | 'server_api' | 'demo_preview'>('firestore');
  const isDemoPreview = dataSource === 'demo_preview';
  const [preset, setPreset] = useState<BiDatePreset>('30d');
  const [customStart, setCustomStart] = useState(monthAgoIso);
  const [customEnd, setCustomEnd] = useState(todayIso);
  const [comparePrevious, setComparePrevious] = useState(true);
  const [growthView, setGrowthView] = useState<'cumulative' | 'new'>('cumulative');
  const [brandMetric, setBrandMetric] = useState<'gmv' | 'listings'>('gmv');

  // Commission / cost config (defaults to null / TBD — never invents rates for live data)
  const [financialConfig, setFinancialConfig] = useState<BiFinancialConfig>(DEFAULT_BI_FINANCIAL_CONFIG);
  const [demoFinancialConfig, setDemoFinancialConfig] = useState<BiFinancialConfig>(DEMO_BI_FINANCIAL_CONFIG);
  const activeFinancialConfig = isDemoPreview ? demoFinancialConfig : financialConfig;
  const [showConfigPanel, setShowConfigPanel] = useState(false);
  const [draftCommission, setDraftCommission] = useState('');
  const [draftCostPerOrder, setDraftCostPerOrder] = useState('');
  const [draftFixedCost, setDraftFixedCost] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  // Data loading state
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [firestoreData, setFirestoreData] = useState<FirestoreBiLoadResult | null>(null);
  const [serverReport, setServerReport] = useState<BiReportMetrics | null>(null);
  const [demoDataset, setDemoDataset] = useState<BiDataset | null>(null);
  const [savedReports, setSavedReports] = useState<SavedBiReportRecord[]>([]);

  // AI state (strictly manual trigger — never auto-called on render/filter change)
  const [cadence, setCadence] = useState<BiSummaryCadence>('weekly');
  const [summaries, setSummaries] = useState<Partial<Record<BiSummaryCadence, BiAiSummaryPayload>>>({});
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [insights, setInsights] = useState<BiAiInsightsPayload | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);
  const [savingReport, setSavingReport] = useState(false);

  const summaryAbortRef = useRef<AbortController | null>(null);
  const insightsAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      summaryAbortRef.current?.abort();
      insightsAbortRef.current?.abort();
    };
  }, []);

  const rangeResolution = useMemo(
    () =>
      resolveBiDateRange({
        preset,
        startDate: customStart,
        endDate: customEnd,
      }),
    [preset, customStart, customEnd]
  );

  const syncDraftConfig = useCallback((cfg: BiFinancialConfig) => {
    setDraftCommission(cfg.commissionRatePct !== null ? String(cfg.commissionRatePct) : '');
    setDraftCostPerOrder(cfg.costPerOrderMinor !== null ? String(cfg.costPerOrderMinor / 100) : '');
    setDraftFixedCost(cfg.fixedCostMinor !== null ? String(cfg.fixedCostMinor / 100) : '');
  }, []);

  const switchDataSource = useCallback(
    (nextSource: 'firestore' | 'server_api' | 'demo_preview') => {
      if (nextSource === dataSource) return;
      summaryAbortRef.current?.abort();
      insightsAbortRef.current?.abort();
      setSummaries({});
      setInsights(null);
      setSummaryError(null);
      setInsightsError(null);
      setLoadError(null);
      setShowConfigPanel(false);
      syncDraftConfig(nextSource === 'demo_preview' ? demoFinancialConfig : financialConfig);
      if (nextSource === 'demo_preview') {
        setDemoDataset(buildDemoBiDataset());
      }
      setDataSource(nextSource);
    },
    [dataSource, demoFinancialConfig, financialConfig, syncDraftConfig]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      if (dataSource === 'demo_preview') {
        setDemoDataset(buildDemoBiDataset());
        syncDraftConfig(demoFinancialConfig);
        return;
      }
      if (dataSource === 'firestore') {
        const [datasetRes, cfg, reports] = await Promise.all([
          loadFirestoreBiDataset(),
          loadBiFinancialConfig(),
          listSavedBiReports(),
        ]);
        setFirestoreData(datasetRes);
        setFinancialConfig(cfg);
        syncDraftConfig(cfg);
        setSavedReports(reports);
      } else {
        if (rangeResolution.error) {
          setLoadError(rangeResolution.error);
          setLoading(false);
          return;
        }
        const rep = await fetchServerBiMetrics({
          preset,
          startDate: customStart,
          endDate: customEnd,
          commissionRatePct: financialConfig.commissionRatePct,
          costPerOrderMinor: financialConfig.costPerOrderMinor,
          fixedCostMinor: financialConfig.fixedCostMinor,
        });
        setServerReport(rep);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load analytics data.');
    } finally {
      setLoading(false);
    }
  }, [
    dataSource,
    demoFinancialConfig,
    preset,
    customStart,
    customEnd,
    rangeResolution.error,
    financialConfig.commissionRatePct,
    financialConfig.costPerOrderMinor,
    financialConfig.fixedCostMinor,
    syncDraftConfig,
  ]);

  useEffect(() => {
    void loadData();
  }, [dataSource]); // Fetch once per data source switch; Firestore and Demo Preview compute filter changes locally!

  const report: BiReportMetrics | null = useMemo(() => {
    if (rangeResolution.error || !rangeResolution.range) return null;
    if (dataSource === 'demo_preview') {
      if (!demoDataset) return null;
      return computeBiReport({
        dataset: demoDataset,
        range: rangeResolution.range,
        financialConfig: demoFinancialConfig,
      });
    }
    if (dataSource === 'server_api') return serverReport;
    if (!firestoreData) return null;
    return computeBiReport({
      dataset: firestoreData.dataset,
      range: rangeResolution.range,
      financialConfig,
    });
  }, [
    dataSource,
    demoDataset,
    demoFinancialConfig,
    firestoreData,
    serverReport,
    rangeResolution,
    financialConfig,
  ]);

  // Refetch server report when filter changes on server_api mode
  useEffect(() => {
    if (dataSource !== 'server_api' || rangeResolution.error) return;
    const timer = window.setTimeout(() => {
      void loadData();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [dataSource, preset, customStart, customEnd, loadData, rangeResolution.error]);

  const handleSaveConfig = async () => {
    const parseRate = draftCommission.trim() === '' ? null : Number(draftCommission);
    const parseCostPerOrder = draftCostPerOrder.trim() === '' ? null : Number(draftCostPerOrder);
    const parseFixedCost = draftFixedCost.trim() === '' ? null : Number(draftFixedCost);

    if (parseRate !== null && (!Number.isFinite(parseRate) || parseRate < 0 || parseRate > 100)) {
      onNotify('Commission rate must be between 0% and 100%.');
      return;
    }
    if (parseCostPerOrder !== null && (!Number.isFinite(parseCostPerOrder) || parseCostPerOrder < 0)) {
      onNotify('Cost per order must be a non-negative INR value.');
      return;
    }
    if (parseFixedCost !== null && (!Number.isFinite(parseFixedCost) || parseFixedCost < 0)) {
      onNotify('Fixed operating cost must be a non-negative INR value.');
      return;
    }

    const nextCfg: BiFinancialConfig = {
      commissionRatePct: parseRate !== null ? Math.round(parseRate * 100) / 100 : null,
      costPerOrderMinor: parseCostPerOrder !== null ? Math.round(parseCostPerOrder * 100) : null,
      fixedCostMinor: parseFixedCost !== null ? Math.round(parseFixedCost * 100) : null,
    };

    if (isDemoPreview) {
      setDemoFinancialConfig(nextCfg);
      setShowConfigPanel(false);
      onNotify('Updated demo preview commission & cost settings (not saved to Firestore).');
      return;
    }

    setSavingConfig(true);
    try {
      await saveBiFinancialConfig(nextCfg);
      setFinancialConfig(nextCfg);
      setShowConfigPanel(false);
      onNotify('Commission & operating cost settings saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save BI financial settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleGenerateSummary = async (targetCadence: BiSummaryCadence) => {
    if (!report || summaryLoading) return;
    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;

    setSummaryLoading(true);
    setSummaryError(null);
    setCadence(targetCadence);

    try {
      const snapshot = buildAnonymizedBiSnapshot(report);
      const result = await requestBiAiSummary(targetCadence, snapshot, controller.signal);
      setSummaries((prev) => ({ ...prev, [targetCadence]: result }));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setSummaryError(err instanceof Error ? err.message : 'Unable to generate summary.');
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleGenerateInsights = async () => {
    if (!report || insightsLoading) return;
    insightsAbortRef.current?.abort();
    const controller = new AbortController();
    insightsAbortRef.current = controller;

    setInsightsLoading(true);
    setInsightsError(null);

    try {
      const snapshot = buildAnonymizedBiSnapshot(report);
      const result = await requestBiAiInsights(snapshot, controller.signal);
      setInsights(result);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setInsightsError(err instanceof Error ? err.message : 'Unable to generate insights.');
    } finally {
      setInsightsLoading(false);
    }
  };

  const handleSaveSummary = async (summary: BiAiSummaryPayload) => {
    if (!report) return;
    if (isDemoPreview) {
      onNotify('Saving reports to Firestore is disabled while in Demo Preview mode.');
      return;
    }
    setSavingReport(true);
    try {
      const saved = await saveBiSummaryReport(summary, report);
      setSavedReports((prev) => [saved, ...prev]);
      onNotify('Saved anonymized AI business report.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save report.');
    } finally {
      setSavingReport(false);
    }
  };

  const handleExportCsv = () => {
    if (!report) return;
    const csv = buildBiReportCsv(report, { isDemoPreview });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const suffix = isDemoPreview ? '-demo-preview' : '';
    link.download = `mobix-bi-report-${report.range.startDate}-to-${report.range.endDate}${suffix}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onNotify(
      isDemoPreview
        ? 'Downloaded labeled [DEMO SAMPLE PREVIEW] CSV report.'
        : 'Downloaded CSV business report.'
    );
  };

  const handleExportPdf = () => {
    onNotify('Opening print preview — choose "Save as PDF" to download.');
    window.print();
  };

  const revenueChartData = useMemo(() => {
    if (!report) return [];
    return report.series.map((pt) => ({
      label: pt.label,
      gmv: Math.round((pt.gmvMinor / 100) * 100) / 100,
      prevGmv: Math.round((pt.prevGmvMinor / 100) * 100) / 100,
      revenue: Math.round((pt.platformRevenueMinor / 100) * 100) / 100,
      refunds: Math.round((pt.refundsMinor / 100) * 100) / 100,
    }));
  }, [report]);

  const brandChartData = useMemo(() => {
    if (!report) return [];
    return report.brands.slice(0, 8).map((b) => ({
      brand: b.brand,
      gmv: Math.round((b.gmvMinor / 100) * 100) / 100,
      activeListings: b.activeListings,
      unitsSold: b.unitsSold,
    }));
  }, [report]);

  const activeSummary = summaries[cadence] ?? null;

  return (
    <div className="space-y-6 bi-print-root">
      {/* Top Toolbar */}
      <div className="flex flex-col gap-4 rounded-2xl mobix-panel-specular p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-bold tracking-tight text-[#0C1E28] dark:text-[#F4F8FB]">
              AI Business Intelligence
            </h2>
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
              {isDemoPreview ? (
                <>
                  Showing isolated <strong className="text-[#0C1E28] dark:text-[#F4F8FB]">in-memory sample data</strong> to preview KPIs, charts,
                  comparisons, AI insights, and exports. Real Firestore records are never modified.
                </>
              ) : (
                <>
                  Live marketplace analytics from{' '}
                  {dataSource === 'firestore' ? 'Cloud Firestore' : 'Express Server API'}. Demo
                  listings are strictly excluded from all KPIs, charts, and financial totals.
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 bi-no-print">
            {!isDemoPreview && (
              <Button
                variant="secondary"
                onClick={() => switchDataSource('demo_preview')}
                className="min-h-11 px-3 text-xs whitespace-nowrap"
              >
                <span>Preview with demo data</span>
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() => {
                if (!showConfigPanel) syncDraftConfig(activeFinancialConfig);
                setShowConfigPanel((v) => !v);
              }}
              className="min-h-11 px-3 text-xs whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Commission & Costs</span>
            </Button>
            <Button
              variant="secondary"
              onClick={handleExportCsv}
              disabled={!report}
              className="min-h-11 px-3 text-xs whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </Button>
            <Button
              variant="primary"
              onClick={handleExportPdf}
              disabled={!report}
              className="min-h-11 px-3 text-xs whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export PDF</span>
            </Button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-3 border-t border-[#0C1E28]/10 dark:border-white/10 bi-no-print">
          <div className="flex flex-wrap items-center gap-1.5">
            {DATE_PRESETS.map(({ id, label }) => {
              const active = preset === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPreset(id)}
                  className={`min-h-10 px-3 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#0C1E28] text-white border-[#0C1E28] dark:bg-[#F5B700] dark:text-[#0B1820] dark:border-[#F5B700] font-bold'
                      : 'bg-white/70 dark:bg-[#08151E]/55 text-[#456272] dark:text-[#A9C0CD] border-[#0C1E28]/12 dark:border-white/12 hover:border-[#B47A00] dark:hover:border-[#F5B700] hover:text-[#0C1E28] dark:hover:text-[#F4F8FB]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[#314E5E] dark:text-[#C8DCE6] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={comparePrevious}
                onChange={(e) => setComparePrevious(e.target.checked)}
                className="h-4 w-4 accent-[#F5B700] rounded"
              />
              <span>Compare previous period</span>
            </label>

            <select
              aria-label="Analytics data source"
              value={dataSource}
              onChange={(e) =>
                switchDataSource(e.target.value as 'firestore' | 'server_api' | 'demo_preview')
              }
              className="min-h-10 rounded-lg border border-[#0C1E28]/14 dark:border-white/14 bg-white/75 dark:bg-[#08151E]/55 px-3 text-xs font-medium text-[#0C1E28] dark:text-[#F4F8FB] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
            >
              <option value="firestore">Source: Cloud Firestore</option>
              <option value="server_api">Source: Server API</option>
              <option value="demo_preview">Source: Demo Preview (Sample)</option>
            </select>

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              aria-label="Refresh analytics data"
              className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-lg border border-[#0C1E28]/14 dark:border-white/14 bg-white/70 dark:bg-[#0B1A24]/55 text-xs font-semibold text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#B47A00] dark:hover:border-[#F5B700] cursor-pointer disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Custom Date Range Picker */}
        {preset === 'custom' && (
          <div className="flex flex-wrap items-end gap-3 pt-2 bi-no-print">
            <label className="flex flex-col gap-1 text-xs font-medium text-[#314E5E] dark:text-[#C8DCE6]">
              <span>Start Date (UTC)</span>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="min-h-10 rounded-lg border border-[#0C1E28]/14 dark:border-white/14 bg-white/75 dark:bg-[#08151E]/55 px-3 text-xs font-mono text-[#0C1E28] dark:text-[#F4F8FB] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[#314E5E] dark:text-[#C8DCE6]">
              <span>End Date (UTC)</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="min-h-10 rounded-lg border border-[#0C1E28]/14 dark:border-white/14 bg-white/75 dark:bg-[#08151E]/55 px-3 text-xs font-mono text-[#0C1E28] dark:text-[#F4F8FB] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
              />
            </label>
            {rangeResolution.error && (
              <p className="text-xs font-medium text-rose-600 dark:text-[#F87171]">{rangeResolution.error}</p>
            )}
          </div>
        )}

        {/* Active Period Readout */}
        {report && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#456272] dark:text-[#A9C0CD] pt-2 border-t border-[#0C1E28]/10 dark:border-white/10">
            <span className="font-mono tabular-nums">
              Period: <strong className="text-[#0C1E28] dark:text-[#F4F8FB]">{report.range.startDate}</strong> to{' '}
              <strong className="text-[#0C1E28] dark:text-[#F4F8FB]">{report.range.endDate}</strong> ({report.range.dayCount}d)
              {comparePrevious && (
                <>
                  {' '}
                  · Compared vs <span className="text-[#1F3A47] dark:text-[#DCE8EF]">{report.range.prevStartDate}</span> to{' '}
                  <span className="text-[#1F3A47] dark:text-[#DCE8EF]">{report.range.prevEndDate}</span>
                </>
              )}
            </span>
            <span className="font-mono text-[11px] tabular-nums">
              Updated {new Date(report.generatedAt).toLocaleString()}
            </span>
          </div>
        )}
      </div>

      {/* Commission & Operating Cost Config Panel */}
      {showConfigPanel && (
        <div className="rounded-2xl border border-[#B47A00]/45 dark:border-[#F5B700]/45 bg-white/75 dark:bg-[#0B1A24]/70 backdrop-blur-xl p-5 space-y-4 bi-no-print">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
              Commission & Operating Cost Settings
            </h3>
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
              {isDemoPreview ? (
                <>
                  Changes here update only the in-memory <strong className="text-[#0C1E28] dark:text-[#F4F8FB]">Demo Preview</strong> simulation
                  and will <strong className="text-[#0C1E28] dark:text-[#F4F8FB]">not</strong> be saved to Firestore.
                </>
              ) : (
                <>
                  Leave blank to keep Platform Revenue and Profit honestly marked as TBD. Values
                  saved here persist to admin-only Firestore <code className="text-[#314E5E] dark:text-[#C8DCE6]">biConfig/default</code>.
                </>
              )}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-[#314E5E] dark:text-[#C8DCE6]">
              <span>Commission Rate (%)</span>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                placeholder="e.g. 5 (blank = TBD)"
                value={draftCommission}
                onChange={(e) => setDraftCommission(e.target.value)}
                className="min-h-11 rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/80 dark:bg-[#08151E]/60 px-3 text-sm font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#66808E] dark:placeholder:text-[#86A1B0] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[#314E5E] dark:text-[#C8DCE6]">
              <span>Cost per Confirmed Order (₹)</span>
              <input
                type="number"
                min="0"
                step="1"
                placeholder="e.g. 120"
                value={draftCostPerOrder}
                onChange={(e) => setDraftCostPerOrder(e.target.value)}
                className="min-h-11 rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/80 dark:bg-[#08151E]/60 px-3 text-sm font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#66808E] dark:placeholder:text-[#86A1B0] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[#314E5E] dark:text-[#C8DCE6]">
              <span>Fixed Period Cost (₹)</span>
              <input
                type="number"
                min="0"
                step="1"
                placeholder="e.g. 25000"
                value={draftFixedCost}
                onChange={(e) => setDraftFixedCost(e.target.value)}
                className="min-h-11 rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/80 dark:bg-[#08151E]/60 px-3 text-sm font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#66808E] dark:placeholder:text-[#86A1B0] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={savingConfig} onClick={() => void handleSaveConfig()}>
              {savingConfig ? 'Saving...' : 'Save Settings'}
            </Button>
            <Button variant="secondary" onClick={() => setShowConfigPanel(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Demo Preview Mode Banner */}
      {isDemoPreview && (
        <Notice tone="warning" title="DEMO PREVIEW ACTIVE — Sample Data Only">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              You are viewing simulated smartphone marketplace transactions, buyers, sellers, and
              listings generated in browser memory. Real Cloud Firestore collections are untouched,
              and saving settings or reports to Firestore is disabled.
            </span>
            <Button
              variant="secondary"
              onClick={() => switchDataSource('firestore')}
              className="min-h-10 px-3 text-xs whitespace-nowrap bi-no-print"
            >
              Switch back to Live Data
            </Button>
          </div>
        </Notice>
      )}

      {/* Warnings / Errors */}
      {loadError && (
        <Notice tone="warning" title="Could not load analytics">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{loadError}</span>
            <Button variant="secondary" onClick={() => void loadData()}>
              Retry
            </Button>
          </div>
        </Notice>
      )}

      {dataSource === 'firestore' && firestoreData && firestoreData.truncatedCollections.length > 0 && (
        <Notice tone="info" title="Bounded read limit reached">
          Queries are capped at 250 documents per collection for cost optimization. Truncated
          collections: <strong>{firestoreData.truncatedCollections.join(', ')}</strong>.
        </Notice>
      )}

      {dataSource === 'firestore' && firestoreData && firestoreData.errors.length > 0 && (
        <Notice tone="warning" title="Partial collection read notice">
          Some collections could not be loaded under the current session:{' '}
          {firestoreData.errors.join(' · ')}.
        </Notice>
      )}

      {loading && !report && <BiSkeleton />}

      {report && (
        <>
          {/* Explicit GMV vs Revenue vs Profit Distinction Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-px overflow-hidden rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-[#0C1E28]/10 dark:bg-white/10">
            <div className="bg-white/75 dark:bg-[#0B1A24]/70 backdrop-blur-xl p-4 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#456272] dark:text-[#A9C0CD]">
                GMV (Gross Order Value)
              </p>
              <p className="text-xl font-extrabold font-mono text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                {formatInrMinor(report.financials.gmvMinor)}
              </p>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                Total value of confirmed/paid orders. Not marketplace income.
              </p>
            </div>
            <div className="bg-white/75 dark:bg-[#0B1A24]/70 backdrop-blur-xl p-4 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#456272] dark:text-[#A9C0CD]">
                Net Platform Revenue
              </p>
              <p className="text-xl font-extrabold font-mono text-[#A36900] dark:text-[#F5B700] tabular-nums">
                {report.financials.revenueStatus === 'configured'
                  ? formatInrMinor(report.financials.netPlatformRevenueMinor)
                  : 'TBD'}
              </p>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                {report.financialConfig.commissionRatePct !== null
                  ? `${report.financialConfig.commissionRatePct}% commission minus refunded commissions.`
                  : 'Set commission % to compute marketplace revenue.'}
              </p>
            </div>
            <div className="bg-white/75 dark:bg-[#0B1A24]/70 backdrop-blur-xl p-4 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#456272] dark:text-[#A9C0CD]">
                Estimated Operating Profit
              </p>
              <p
                className={`text-xl font-extrabold font-mono tabular-nums ${
                  report.financials.estimatedProfitMinor === null
                    ? 'text-[#0C1E28] dark:text-[#F4F8FB]'
                    : report.financials.estimatedProfitMinor < 0
                      ? 'text-rose-600 dark:text-[#F87171]'
                      : 'text-emerald-700 dark:text-[#4ADE80]'
                }`}
              >
                {report.financials.estimatedProfitMinor !== null
                  ? formatInrMinor(report.financials.estimatedProfitMinor)
                  : 'TBD'}
              </p>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                {report.financials.profitStatus === 'configured'
                  ? `Net revenue minus ${formatInrMinor(report.financials.operatingCostMinor)} entered operating costs.`
                  : 'Requires commission rate and optional cost basis.'}
              </p>
            </div>
          </div>

          {/* 8 KPI Cards (Revenue, Orders, Customers, Sellers, Listings, Commissions, Refunds, AOV) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl mobix-panel-specular p-5 space-y-1.5">
              <p className="text-xs font-medium text-[#456272] dark:text-[#A9C0CD]">Platform Revenue (Net)</p>
              <p className="text-2xl font-extrabold font-mono text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                {report.financials.revenueStatus === 'configured'
                  ? formatInrMinor(report.financials.netPlatformRevenueMinor)
                  : 'TBD'}
              </p>
              <div className="flex items-center justify-between gap-2">
                <DeltaLabel
                  deltaPct={report.financials.netRevenueDeltaPct}
                  showComparison={comparePrevious && report.financials.revenueStatus === 'configured'}
                />
                {report.financials.revenueStatus === 'TBD' && (
                  <span className="text-[11px] font-mono text-[#A36900] dark:text-[#F5B700]">Rate unconfigured</span>
                )}
              </div>
            </div>

            <div className="rounded-xl mobix-panel-specular p-5 space-y-1.5">
              <p className="text-xs font-medium text-[#456272] dark:text-[#A9C0CD]">Orders (Confirmed / Total)</p>
              <p className="text-2xl font-extrabold font-mono text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                {report.kpis.confirmedOrders.current}
                <span className="text-sm font-medium text-[#456272] dark:text-[#A9C0CD]">
                  {' '}
                  / {report.kpis.orders.current}
                </span>
              </p>
              <DeltaLabel
                deltaPct={report.kpis.confirmedOrders.deltaPct}
                showComparison={comparePrevious}
              />
            </div>

            <div className="rounded-xl mobix-panel-specular p-5 space-y-1.5">
              <p className="text-xs font-medium text-[#456272] dark:text-[#A9C0CD]">Customers (New / Total)</p>
              <p className="text-2xl font-extrabold font-mono text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                {report.kpis.customers.current}
                <span className="text-sm font-medium text-[#456272] dark:text-[#A9C0CD]">
                  {' '}
                  / {report.kpis.totalCustomers}
                </span>
              </p>
              <DeltaLabel
                deltaPct={report.kpis.customers.deltaPct}
                showComparison={comparePrevious}
              />
            </div>

            <div className="rounded-xl mobix-panel-specular p-5 space-y-1.5">
              <p className="text-xs font-medium text-[#456272] dark:text-[#A9C0CD]">Sellers (Approved / Pending)</p>
              <p className="text-2xl font-extrabold font-mono text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                {report.kpis.approvedSellers}
                <span className="text-sm font-medium text-[#A36900] dark:text-[#F5B700]">
                  {' '}
                  / {report.kpis.pendingSellers}
                </span>
              </p>
              <DeltaLabel
                deltaPct={report.kpis.sellers.deltaPct}
                showComparison={comparePrevious}
              />
            </div>

            <div className="rounded-xl mobix-panel-specular p-5 space-y-1.5">
              <p className="text-xs font-medium text-[#456272] dark:text-[#A9C0CD]">Real Listings (Active / Total)</p>
              <p className="text-2xl font-extrabold font-mono text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                {report.kpis.activeListings}
                <span className="text-sm font-medium text-[#456272] dark:text-[#A9C0CD]">
                  {' '}
                  / {report.kpis.totalRealListings}
                </span>
              </p>
              <p className="text-[11px] font-mono text-[#456272] dark:text-[#A9C0CD] tabular-nums">
                {report.kpis.listingsCreated.current} added in period
              </p>
            </div>

            <div className="rounded-xl mobix-panel-specular p-5 space-y-1.5">
              <p className="text-xs font-medium text-[#456272] dark:text-[#A9C0CD]">Gross Commissions</p>
              <p className="text-2xl font-extrabold font-mono text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                {report.financials.revenueStatus === 'configured'
                  ? formatInrMinor(report.financials.grossCommissionMinor)
                  : 'TBD'}
              </p>
              <p className="text-[11px] font-mono text-[#456272] dark:text-[#A9C0CD] tabular-nums">
                {report.financialConfig.commissionRatePct !== null
                  ? `At ${report.financialConfig.commissionRatePct}% of GMV`
                  : 'Configure rate above'}
              </p>
            </div>

            <div className="rounded-xl mobix-panel-specular p-5 space-y-1.5">
              <p className="text-xs font-medium text-[#456272] dark:text-[#A9C0CD]">Refunds (Gross)</p>
              <p className="text-2xl font-extrabold font-mono text-rose-600 dark:text-[#F87171] tabular-nums">
                {formatInrMinor(report.financials.refundsMinor)}
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-[#456272] dark:text-[#A9C0CD] tabular-nums">
                  {report.kpis.refundCount.current} event(s)
                </span>
                <DeltaLabel
                  deltaPct={report.financials.refundsDeltaPct}
                  showComparison={comparePrevious}
                  invertGood
                />
              </div>
            </div>

            <div className="rounded-xl mobix-panel-specular p-5 space-y-1.5">
              <p className="text-xs font-medium text-[#456272] dark:text-[#A9C0CD]">Average Order Value</p>
              <p className="text-2xl font-extrabold font-mono text-sky-700 dark:text-[#60A5FA] tabular-nums">
                {formatInrMinor(report.financials.avgOrderValueMinor)}
              </p>
              <DeltaLabel
                deltaPct={report.financials.aovDeltaPct}
                showComparison={comparePrevious}
              />
            </div>
          </div>

          {report.hasOtherCurrencies && (
            <Notice tone="info" title="Multi-currency orders detected">
              Headline KPIs reflect INR orders only. Totals by currency:{' '}
              {Object.entries(report.gmvByCurrency)
                .map(([cur, amt]) => `${cur} ${(amt / 100).toLocaleString()}`)
                .join(' · ')}
            </Notice>
          )}

          {/* Honest Empty State Notice for New Marketplace */}
          {report.isEmpty && !isDemoPreview && (
            <Notice tone="info" title="No confirmed sales in this period yet">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span>
                  This is expected for a new marketplace. Once buyers place real orders and complete
                  payments, GMV, revenue, refunds, top-selling rankings, and trend graphs populate
                  automatically from live database records. Account growth and active real listing
                  counts below remain live.
                </span>
                <Button
                  variant="secondary"
                  onClick={() => switchDataSource('demo_preview')}
                  className="min-h-10 px-3 text-xs whitespace-nowrap shrink-0 bi-no-print"
                >
                  Preview with demo data
                </Button>
              </div>
            </Notice>
          )}

          {/* Interactive Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 1. GMV, Revenue & Refunds */}
            <div className="rounded-2xl mobix-panel-specular p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">GMV, Revenue & Refunds</h3>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Values in INR across {report.range.label}</p>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={revenueChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: tickFill }} tickLine={false} />
                    <YAxis
                      tickFormatter={formatInrCompact}
                      tick={{ fontSize: 11, fill: tickFill }}
                      tickLine={false}
                      axisLine={false}
                      width={56}
                    />
                    <Tooltip
                      formatter={(val: unknown, name: unknown) => [
                        `₹${Number(val ?? 0).toLocaleString('en-IN')}`,
                        String(name),
                      ]}
                      contentStyle={tooltipStyle}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', color: legendColor }} />
                    <Area
                      type="monotone"
                      dataKey="gmv"
                      name="GMV"
                      fill="#F5B700"
                      fillOpacity={0.16}
                      stroke="#F5B700"
                      strokeWidth={2}
                    />
                    {comparePrevious && (
                      <Line
                        type="monotone"
                        dataKey="prevGmv"
                        name="Prev Period GMV"
                        stroke={isDark ? '#86A1B0' : '#66808E'}
                        strokeDasharray="4 4"
                        dot={false}
                        strokeWidth={1.5}
                      />
                    )}
                    <Bar dataKey="revenue" name="Platform Revenue" fill="#22C55E" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="refunds" name="Refunds" fill="#EF4444" radius={[3, 3, 0, 0]} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 2. Orders / Sales Volume */}
            <div className="rounded-2xl mobix-panel-specular p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Order & Sales Volume</h3>
                <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Total placed vs. confirmed paid orders</p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: tickFill }} tickLine={false} />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: tickFill }}
                      tickLine={false}
                      axisLine={false}
                      width={36}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '11px', color: legendColor }} />
                    <Bar dataKey="ordersCount" name="Total Orders" fill={isDark ? '#4F6C7E' : '#8EA7B5'} radius={[3, 3, 0, 0]} />
                    <Bar
                      dataKey="confirmedOrdersCount"
                      name="Confirmed Sales"
                      fill="#F5B700"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 3. Customer & Seller Growth */}
            <div className="rounded-2xl mobix-panel-specular p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Customer & Seller Growth</h3>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                    {growthView === 'cumulative' ? 'Cumulative accounts over time' : 'New signups per bucket'}
                  </p>
                </div>
                <div className="flex gap-1 bi-no-print">
                  <button
                    type="button"
                    aria-pressed={growthView === 'cumulative'}
                    onClick={() => setGrowthView('cumulative')}
                    className={`min-h-8 px-2.5 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                      growthView === 'cumulative'
                        ? 'bg-[#0C1E28] text-white border-[#0C1E28] dark:bg-[#F5B700] dark:text-[#0B1820] dark:border-[#F5B700]'
                        : 'bg-white/70 dark:bg-[#08151E]/55 text-[#456272] dark:text-[#A9C0CD] border-[#0C1E28]/12 dark:border-white/12 hover:text-[#0C1E28] dark:hover:text-[#F4F8FB]'
                    }`}
                  >
                    Total
                  </button>
                  <button
                    type="button"
                    aria-pressed={growthView === 'new'}
                    onClick={() => setGrowthView('new')}
                    className={`min-h-8 px-2.5 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                      growthView === 'new'
                        ? 'bg-[#0C1E28] text-white border-[#0C1E28] dark:bg-[#F5B700] dark:text-[#0B1820] dark:border-[#F5B700]'
                        : 'bg-white/70 dark:bg-[#08151E]/55 text-[#456272] dark:text-[#A9C0CD] border-[#0C1E28]/12 dark:border-white/12 hover:text-[#0C1E28] dark:hover:text-[#F4F8FB]'
                    }`}
                  >
                    New
                  </button>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={report.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: tickFill }} tickLine={false} />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: tickFill }}
                      tickLine={false}
                      axisLine={false}
                      width={36}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '11px', color: legendColor }} />
                    <Line
                      type="monotone"
                      dataKey={growthView === 'cumulative' ? 'cumulativeCustomers' : 'newCustomers'}
                      name="Customers"
                      stroke="#3B82F6"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey={growthView === 'cumulative' ? 'cumulativeSellers' : 'newSellers'}
                      name="Sellers"
                      stroke="#F5B700"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 4. Smartphone Brands */}
            <div className="rounded-2xl mobix-panel-specular p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Smartphone Brands</h3>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                    {brandMetric === 'gmv' ? 'GMV from real confirmed sales' : 'Active real listings count'}
                  </p>
                </div>
                <div className="flex gap-1 bi-no-print">
                  <button
                    type="button"
                    aria-pressed={brandMetric === 'gmv'}
                    onClick={() => setBrandMetric('gmv')}
                    className={`min-h-8 px-2.5 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                      brandMetric === 'gmv'
                        ? 'bg-[#0C1E28] text-white border-[#0C1E28] dark:bg-[#F5B700] dark:text-[#0B1820] dark:border-[#F5B700]'
                        : 'bg-white/70 dark:bg-[#08151E]/55 text-[#456272] dark:text-[#A9C0CD] border-[#0C1E28]/12 dark:border-white/12 hover:text-[#0C1E28] dark:hover:text-[#F4F8FB]'
                    }`}
                  >
                    By GMV
                  </button>
                  <button
                    type="button"
                    aria-pressed={brandMetric === 'listings'}
                    onClick={() => setBrandMetric('listings')}
                    className={`min-h-8 px-2.5 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                      brandMetric === 'listings'
                        ? 'bg-[#0C1E28] text-white border-[#0C1E28] dark:bg-[#F5B700] dark:text-[#0B1820] dark:border-[#F5B700]'
                        : 'bg-white/70 dark:bg-[#08151E]/55 text-[#456272] dark:text-[#A9C0CD] border-[#0C1E28]/12 dark:border-white/12 hover:text-[#0C1E28] dark:hover:text-[#F4F8FB]'
                    }`}
                  >
                    By Supply
                  </button>
                </div>
              </div>
              {brandChartData.length === 0 ? (
                <div className="flex h-64 items-center justify-center rounded-xl bg-white/55 dark:bg-[#08151E]/55 border border-[#0C1E28]/12 dark:border-white/12 px-4 text-center text-xs text-[#456272] dark:text-[#A9C0CD]">
                  No real brand listings or confirmed sales yet. Demo catalog brands are excluded.
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={brandChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                      <XAxis
                        type="number"
                        tickFormatter={brandMetric === 'gmv' ? formatInrCompact : undefined}
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: tickFill }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="brand"
                        width={76}
                        tick={{ fontSize: 11, fill: categoryTickFill }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        formatter={(val: unknown) => [
                          brandMetric === 'gmv'
                            ? `₹${Number(val ?? 0).toLocaleString('en-IN')}`
                            : `${Number(val ?? 0)} listing(s)`,
                          brandMetric === 'gmv' ? 'GMV' : 'Active Listings',
                        ]}
                        contentStyle={tooltipStyle}
                      />
                      <Bar
                        dataKey={brandMetric === 'gmv' ? 'gmv' : 'activeListings'}
                        fill={brandMetric === 'gmv' ? '#F5B700' : '#3B82F6'}
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Top-Selling Brands, Products & Sellers Tables */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            {/* Top Brands */}
            <div className="rounded-2xl mobix-panel-specular p-5 space-y-3 overflow-x-auto">
              <h3 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Top-Selling Brands</h3>
              {report.brands.length === 0 ? (
                <p className="text-xs text-[#456272] dark:text-[#A9C0CD] py-4">No real brand activity yet.</p>
              ) : (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#0C1E28]/10 dark:border-white/10 text-[#456272] dark:text-[#A9C0CD]">
                      <th className="py-2 text-left font-medium">Brand</th>
                      <th className="py-2 text-right font-medium">Units</th>
                      <th className="py-2 text-right font-medium">Supply</th>
                      <th className="py-2 text-right font-medium">GMV</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0C1E28]/10 dark:divide-white/10">
                    {report.brands.slice(0, 6).map((b) => (
                      <tr key={b.brand} className="hover:bg-[#0C1E28]/4 dark:hover:bg-white/6 transition-colors">
                        <td className="h-10 pr-2 font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">{b.brand}</td>
                        <td className="h-10 px-2 text-right font-mono tabular-nums text-[#314E5E] dark:text-[#C8DCE6]">
                          {b.unitsSold}
                        </td>
                        <td className="h-10 px-2 text-right font-mono tabular-nums text-[#314E5E] dark:text-[#C8DCE6]">
                          {b.activeListings}
                        </td>
                        <td className="h-10 pl-2 text-right font-mono font-semibold tabular-nums text-[#A36900] dark:text-[#F5B700]">
                          {formatInrMinor(b.gmvMinor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Top Products */}
            <div className="rounded-2xl mobix-panel-specular p-5 space-y-3 overflow-x-auto">
              <h3 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Top-Selling Products</h3>
              {report.topProducts.length === 0 ? (
                <p className="text-xs text-[#456272] dark:text-[#A9C0CD] py-4">
                  No confirmed product sales in this period yet.
                </p>
              ) : (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#0C1E28]/10 dark:border-white/10 text-[#456272] dark:text-[#A9C0CD]">
                      <th className="py-2 text-left font-medium">Phone</th>
                      <th className="py-2 text-right font-medium">Units</th>
                      <th className="py-2 text-right font-medium">GMV</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0C1E28]/10 dark:divide-white/10">
                    {report.topProducts.slice(0, 6).map((p) => (
                      <tr key={p.phoneId} className="hover:bg-[#0C1E28]/4 dark:hover:bg-white/6 transition-colors">
                        <td className="h-10 pr-2">
                          <div className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB] line-clamp-1">{p.title}</div>
                          <div className="text-[11px] text-[#456272] dark:text-[#A9C0CD]">{p.brand}</div>
                        </td>
                        <td className="h-10 px-2 text-right font-mono tabular-nums text-[#314E5E] dark:text-[#C8DCE6]">
                          {p.unitsSold}
                        </td>
                        <td className="h-10 pl-2 text-right font-mono font-semibold tabular-nums text-[#A36900] dark:text-[#F5B700]">
                          {formatInrMinor(p.gmvMinor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Top Sellers */}
            <div className="rounded-2xl mobix-panel-specular p-5 space-y-3 overflow-x-auto">
              <h3 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Top Sellers</h3>
              {report.topSellers.length === 0 ? (
                <p className="text-xs text-[#456272] dark:text-[#A9C0CD] py-4">No active sellers or sales recorded yet.</p>
              ) : (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#0C1E28]/10 dark:border-white/10 text-[#456272] dark:text-[#A9C0CD]">
                      <th className="py-2 text-left font-medium">Seller</th>
                      <th className="py-2 text-right font-medium">Orders</th>
                      <th className="py-2 text-right font-medium">GMV</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0C1E28]/10 dark:divide-white/10">
                    {report.topSellers.slice(0, 6).map((s) => (
                      <tr key={s.sellerId} className="hover:bg-[#0C1E28]/4 dark:hover:bg-white/6 transition-colors">
                        <td className="h-10 pr-2">
                          <div className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB] line-clamp-1">
                            {s.sellerName}
                          </div>
                          <div className="text-[11px] text-[#456272] dark:text-[#A9C0CD]">
                            {s.activeListings} live listing(s)
                          </div>
                        </td>
                        <td className="h-10 px-2 text-right font-mono tabular-nums text-[#314E5E] dark:text-[#C8DCE6]">
                          {s.orderCount}
                        </td>
                        <td className="h-10 pl-2 text-right font-mono font-semibold tabular-nums text-[#A36900] dark:text-[#F5B700]">
                          {formatInrMinor(s.gmvMinor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* AI Summaries & AI Insights Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* AI Business Summaries */}
            <div className="rounded-2xl mobix-panel-specular p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">AI Business Summaries</h3>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                    Generated on demand from anonymized KPI aggregates (zero PII sent to AI).
                  </p>
                </div>
                <div className="flex gap-1 bi-no-print">
                  {SUMMARY_CADENCES.map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={cadence === id}
                      onClick={() => setCadence(id)}
                      className={`min-h-9 px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                        cadence === id
                          ? 'bg-[#0C1E28] text-white border-[#0C1E28] dark:bg-[#F5B700] dark:text-[#0B1820] dark:border-[#F5B700]'
                          : 'bg-white/70 dark:bg-[#08151E]/55 text-[#456272] dark:text-[#A9C0CD] border-[#0C1E28]/12 dark:border-white/12 hover:text-[#0C1E28] dark:hover:text-[#F4F8FB]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 bi-no-print">
                <Button
                  variant="primary"
                  disabled={summaryLoading}
                  onClick={() => void handleGenerateSummary(cadence)}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {summaryLoading
                      ? 'Generating...'
                      : `Generate ${cadence.charAt(0).toUpperCase() + cadence.slice(1)} Summary`}
                  </span>
                </Button>
                {activeSummary && !isDemoPreview && (
                  <Button
                    variant="secondary"
                    disabled={savingReport}
                    onClick={() => void handleSaveSummary(activeSummary)}
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{savingReport ? 'Saving...' : 'Save Report'}</span>
                  </Button>
                )}
                {activeSummary && isDemoPreview && (
                  <span className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                    Demo preview summaries cannot be archived to Firestore.
                  </span>
                )}
              </div>

              {summaryError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-[#FCA5A5]">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-[#F87171]" aria-hidden="true" />
                  <span>{summaryError}</span>
                </div>
              )}

              {activeSummary ? (
                <div className="space-y-3 rounded-xl bg-white/75 dark:bg-[#08151E]/55 border border-[#0C1E28]/12 dark:border-white/12 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#456272] dark:text-[#A9C0CD]">
                    <span className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                      {activeSummary.provider === 'gemini'
                        ? `Gemini (${activeSummary.model ?? 'ai'})`
                        : 'Rule-based fallback'}
                      {activeSummary.cached ? ' · cached' : ''}
                    </span>
                    <span className="tabular-nums">
                      {new Date(activeSummary.generatedAt).toLocaleString()}
                    </span>
                  </div>
                  {activeSummary.notice && (
                    <p className="text-[11px] text-[#A36900] dark:text-[#F5B700]">{activeSummary.notice}</p>
                  )}
                  <h4 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{activeSummary.title}</h4>
                  <p className="text-xs leading-relaxed text-[#314E5E] dark:text-[#C8DCE6]">
                    {activeSummary.executiveSummary}
                  </p>
                  {activeSummary.highlights.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#456272] dark:text-[#A9C0CD]">
                        Highlights
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#314E5E] dark:text-[#C8DCE6]">
                        {activeSummary.highlights.map((h, i) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {activeSummary.watchouts.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-[#F87171]">
                        Watchouts
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#314E5E] dark:text-[#C8DCE6]">
                        {activeSummary.watchouts.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {activeSummary.nextActions.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-[#4ADE80]">
                        Recommended Next Steps
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[#314E5E] dark:text-[#C8DCE6]">
                        {activeSummary.nextActions.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#0C1E28]/20 dark:border-white/20 p-6 text-center text-xs text-[#456272] dark:text-[#A9C0CD]">
                  Select Daily, Weekly, or Monthly and click <strong className="text-[#0C1E28] dark:text-[#F4F8FB]">Generate Summary</strong> to
                  create an executive readout from real database metrics.
                </div>
              )}
            </div>

            {/* AI Insights & Improvement Suggestions */}
            <div className="rounded-2xl mobix-panel-specular p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                    AI Trend Insights & Improvements
                  </h3>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                    Explains revenue, refund, and supply trends with concrete next actions.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  disabled={insightsLoading}
                  onClick={() => void handleGenerateInsights()}
                  className="bi-no-print"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{insightsLoading ? 'Analyzing...' : 'Generate Insights'}</span>
                </Button>
              </div>

              {insightsError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-[#FCA5A5]">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-[#F87171]" aria-hidden="true" />
                  <span>{insightsError}</span>
                </div>
              )}

              {insights ? (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#456272] dark:text-[#A9C0CD]">
                      <span className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                        {insights.provider === 'gemini'
                          ? `Gemini (${insights.model ?? 'ai'})`
                          : 'Rule-based fallback'}
                        {insights.cached ? ' · cached' : ''}
                      </span>
                      <span className="tabular-nums">
                        {new Date(insights.generatedAt).toLocaleString()}
                      </span>
                    </div>
                    {insights.notice && (
                      <p className="text-[11px] text-[#A36900] dark:text-[#F5B700]">{insights.notice}</p>
                    )}
                    <p className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB] pt-1">{insights.headline}</p>
                  </div>

                  {insights.trends.length > 0 && (
                    <div className="divide-y divide-[#0C1E28]/10 dark:divide-white/10 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55">
                      {insights.trends.map((t, i) => (
                        <div key={i} className="p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{t.title}</p>
                            <span
                              className={`text-[10px] font-mono font-semibold uppercase ${
                                t.sentiment === 'positive'
                                  ? 'text-emerald-700 dark:text-[#4ADE80]'
                                  : t.sentiment === 'attention'
                                    ? 'text-rose-600 dark:text-[#F87171]'
                                    : 'text-[#456272] dark:text-[#A9C0CD]'
                              }`}
                            >
                              {t.sentiment}
                            </span>
                          </div>
                          <p className="text-xs text-[#314E5E] dark:text-[#C8DCE6]">{t.detail}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {insights.recommendations.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#456272] dark:text-[#A9C0CD]">
                        Suggested Improvements
                      </p>
                      <div className="divide-y divide-[#0C1E28]/10 dark:divide-white/10 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55">
                        {insights.recommendations.map((rec, i) => (
                          <div key={i} className="p-3 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{rec.action}</p>
                              <span
                                className={`text-[10px] font-mono font-semibold uppercase ${
                                  rec.priority === 'high'
                                    ? 'text-rose-600 dark:text-[#F87171]'
                                    : rec.priority === 'medium'
                                      ? 'text-[#A36900] dark:text-[#F5B700]'
                                      : 'text-[#456272] dark:text-[#A9C0CD]'
                                }`}
                              >
                                {rec.priority} priority
                              </span>
                            </div>
                            <p className="text-xs text-[#314E5E] dark:text-[#C8DCE6]">{rec.rationale}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#0C1E28]/20 dark:border-white/20 p-6 text-center text-xs text-[#456272] dark:text-[#A9C0CD]">
                  Click <strong className="text-[#0C1E28] dark:text-[#F4F8FB]">Generate Insights</strong> to analyze trends and receive prioritized
                  recommendations grounded strictly in your live metrics.
                </div>
              )}
            </div>
          </div>

          {/* Saved Reports History (Firestore biReports) */}
          {dataSource === 'firestore' && (
            <div className="rounded-2xl mobix-panel-specular p-5 space-y-3 bi-no-print">
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Saved Business Reports</h3>
                <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                  Immutable anonymized snapshots stored in admin-only Firestore{' '}
                  <code className="text-[#314E5E] dark:text-[#C8DCE6]">biReports</code>.
                </p>
              </div>
              {savedReports.length === 0 ? (
                <EmptyState
                  title="No saved reports yet"
                  description="Generate a Daily, Weekly, or Monthly summary above and click Save Report to archive it here."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#0C1E28]/10 dark:border-white/10 text-[#456272] dark:text-[#A9C0CD]">
                        <th className="py-2 text-left font-medium">Report</th>
                        <th className="py-2 text-left font-medium">Cadence</th>
                        <th className="py-2 text-right font-medium">GMV</th>
                        <th className="py-2 text-right font-medium">Orders</th>
                        <th className="py-2 text-left pl-4 font-medium">Saved</th>
                        <th className="py-2 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#0C1E28]/10 dark:divide-white/10">
                      {savedReports.map((sr) => (
                        <tr key={sr.id} className="hover:bg-[#0C1E28]/4 dark:hover:bg-white/6 transition-colors">
                          <td className="py-2.5 pr-3">
                            <p className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">{sr.title}</p>
                            <p className="text-[11px] text-[#456272] dark:text-[#A9C0CD] line-clamp-1">
                              {sr.executiveSummary}
                            </p>
                          </td>
                          <td className="py-2.5 pr-3 font-mono uppercase text-[#314E5E] dark:text-[#C8DCE6]">
                            {sr.cadence}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#A36900] dark:text-[#F5B700]">
                            ₹{sr.gmvInr.toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#314E5E] dark:text-[#C8DCE6]">
                            {sr.confirmedOrders}
                          </td>
                          <td className="py-2.5 pl-4 font-mono tabular-nums text-[#456272] dark:text-[#A9C0CD] whitespace-nowrap">
                            {new Date(sr.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              aria-label={`Delete saved report ${sr.title}`}
                              onClick={async () => {
                                await deleteSavedBiReport(sr.id);
                                setSavedReports((prev) => prev.filter((item) => item.id !== sr.id));
                                onNotify('Saved BI report deleted.');
                              }}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#0C1E28]/14 dark:border-white/14 text-rose-600 dark:text-[#F87171] hover:bg-rose-500/15 cursor-pointer transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
