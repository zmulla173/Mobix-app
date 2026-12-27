import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { buildDemoBiDataset, DEMO_BI_FINANCIAL_CONFIG } from '../data/biDemoDataset.ts';
import {
  buildCopilotContextFromDataset,
  type CopilotAssistantResponse,
  type CopilotChartSpec,
  type CopilotContextPayload,
  type CopilotConversationSummary,
  type CopilotDataSource,
  type CopilotHistoryTurn,
  type CopilotMessageRecord,
  type CopilotRecommendation,
} from '../lib/copilotTypes.ts';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { loadBiFinancialConfig, loadFirestoreBiDataset } from './biService.ts';
import { timestampToIso } from './firestorePayload.ts';

const CONV_COLLECTION = 'copilotConversations';
const MAX_CONV_LIST = 25;
const MAX_MSG_LIST = 100;

async function getAdminBearerHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Verified Admin Google sign-in is required to use AI Admin Copilot.');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function prepareCopilotContext(dataSource: CopilotDataSource): Promise<{
  context: CopilotContextPayload | null;
  commissionRatePct: number | null;
  costPerOrderMinor: number | null;
  fixedCostMinor: number | null;
  warnings: string[];
}> {
  if (dataSource === 'demo_preview') {
    const context = buildCopilotContextFromDataset({
      dataset: buildDemoBiDataset(),
      financialConfig: DEMO_BI_FINANCIAL_CONFIG,
      sourceLabel: 'Isolated Demo Preview (Sample)',
      isDemoPreview: true,
    });
    return {
      context,
      commissionRatePct: DEMO_BI_FINANCIAL_CONFIG.commissionRatePct,
      costPerOrderMinor: DEMO_BI_FINANCIAL_CONFIG.costPerOrderMinor,
      fixedCostMinor: DEMO_BI_FINANCIAL_CONFIG.fixedCostMinor,
      warnings: [],
    };
  }

  if (dataSource === 'server_api') {
    const cfg = await loadBiFinancialConfig();
    return {
      context: null,
      commissionRatePct: cfg.commissionRatePct,
      costPerOrderMinor: cfg.costPerOrderMinor,
      fixedCostMinor: cfg.fixedCostMinor,
      warnings: [],
    };
  }

  const [datasetRes, cfg] = await Promise.all([loadFirestoreBiDataset(), loadBiFinancialConfig()]);
  const warnings = [...datasetRes.errors];
  if (datasetRes.truncatedCollections.length > 0) {
    warnings.push(
      `Read cap (250 docs) reached on: ${datasetRes.truncatedCollections.join(', ')}.`
    );
  }
  const context = buildCopilotContextFromDataset({
    dataset: datasetRes.dataset,
    financialConfig: cfg,
    sourceLabel: 'Cloud Firestore (Live)',
    isDemoPreview: false,
  });
  return {
    context,
    commissionRatePct: cfg.commissionRatePct,
    costPerOrderMinor: cfg.costPerOrderMinor,
    fixedCostMinor: cfg.fixedCostMinor,
    warnings,
  };
}

export async function sendCopilotChatRequest(params: {
  question: string;
  dataSource: CopilotDataSource;
  history: CopilotHistoryTurn[];
  context: CopilotContextPayload | null;
  commissionRatePct: number | null;
  costPerOrderMinor: number | null;
  fixedCostMinor: number | null;
  signal?: AbortSignal;
}): Promise<CopilotAssistantResponse> {
  const headers = await getAdminBearerHeaders();
  const resp = await fetch('/api/v1/admin/copilot/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      question: params.question.trim().slice(0, 500),
      dataSource: params.dataSource,
      history: params.history.slice(-8),
      context: params.context,
      commissionRatePct: params.commissionRatePct,
      costPerOrderMinor: params.costPerOrderMinor,
      fixedCostMinor: params.fixedCostMinor,
    }),
    signal: params.signal,
  });

  const body = (await resp.json().catch(() => ({}))) as {
    response?: CopilotAssistantResponse;
    message?: string;
    retryAfter?: number;
  };

  if (!resp.ok || !body.response) {
    if (resp.status === 429) {
      throw new Error(
        `AI Copilot rate limit reached. Please wait ${body.retryAfter ?? 30}s and retry.`
      );
    }
    throw new Error(body.message || 'Unable to get a response from AI Admin Copilot.');
  }
  return body.response;
}

/* ---------------- Firestore Conversation History (Live Admins Only) ---------------- */

export async function listCopilotConversations(): Promise<CopilotConversationSummary[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, CONV_COLLECTION),
        where('ownerUid', '==', uid),
        limit(MAX_CONV_LIST)
      )
    );
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id ?? d.id),
          ownerUid: String(data.ownerUid ?? uid),
          title: String(data.title ?? 'New conversation'),
          dataSource: data.dataSource === 'server_api' ? ('server_api' as const) : ('firestore' as const),
          messageCount: Number(data.messageCount ?? 0),
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    console.warn('[Copilot] Unable to load conversation history:', err);
    return [];
  }
}

export async function loadCopilotMessages(conversationId: string): Promise<CopilotMessageRecord[]> {
  const path = `${CONV_COLLECTION}/${conversationId}/messages`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(MAX_MSG_LIST)));
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        let chart: CopilotChartSpec | null = null;
        if (typeof data.chartJson === 'string' && data.chartJson.length > 2) {
          try {
            chart = JSON.parse(data.chartJson) as CopilotChartSpec;
          } catch {
            chart = null;
          }
        }
        let recommendations: CopilotRecommendation[] = [];
        if (typeof data.recommendationsJson === 'string' && data.recommendationsJson.length > 1) {
          try {
            const parsed = JSON.parse(data.recommendationsJson);
            if (Array.isArray(parsed)) recommendations = parsed as CopilotRecommendation[];
          } catch {
            recommendations = [];
          }
        }
        return {
          id: String(data.id ?? d.id),
          role: data.role === 'assistant' ? ('assistant' as const) : ('user' as const),
          content: String(data.content ?? ''),
          actualFacts: Array.isArray(data.actualFacts)
            ? data.actualFacts.map((item) => String(item))
            : [],
          predictions: Array.isArray(data.predictions)
            ? data.predictions.map((item) => String(item))
            : [],
          recommendations,
          chart,
          followUps: Array.isArray(data.followUps)
            ? data.followUps.map((item) => String(item))
            : [],
          toolsUsed: Array.isArray(data.toolsUsed)
            ? data.toolsUsed.map((item) => String(item))
            : [],
          provider:
            data.provider === 'gemini'
              ? ('gemini' as const)
              : data.provider === 'deterministic_fallback'
                ? ('deterministic_fallback' as const)
                : ('user' as const),
          notice: typeof data.notice === 'string' ? data.notice : null,
          createdAt: timestampToIso(data.createdAt),
        };
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCopilotConversation(params: {
  title: string;
  dataSource: 'firestore' | 'server_api';
}): Promise<CopilotConversationSummary> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin sign-in is required to save conversations.');
  const id = `conv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const cleanTitle = params.title.trim().slice(0, 120) || 'Admin analytics chat';
  const path = `${CONV_COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, CONV_COLLECTION, id), {
      id,
      ownerUid: uid,
      title: cleanTitle,
      dataSource: params.dataSource,
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nowIso = new Date().toISOString();
    return {
      id,
      ownerUid: uid,
      title: cleanTitle,
      dataSource: params.dataSource,
      messageCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function appendCopilotMessage(params: {
  conversationId: string;
  message: CopilotMessageRecord;
  nextMessageCount: number;
  title?: string;
}): Promise<void> {
  const msgPath = `${CONV_COLLECTION}/${params.conversationId}/messages/${params.message.id}`;
  const chartJson = params.message.chart ? JSON.stringify(params.message.chart).slice(0, 15900) : '';
  const recommendationsJson = JSON.stringify(params.message.recommendations.slice(0, 4)).slice(0, 3900);
  try {
    await setDoc(doc(db, CONV_COLLECTION, params.conversationId, 'messages', params.message.id), {
      id: params.message.id,
      role: params.message.role,
      content: params.message.content.slice(0, 2000),
      actualFacts: params.message.actualFacts.slice(0, 8).map((s) => s.slice(0, 300)),
      predictions: params.message.predictions.slice(0, 6).map((s) => s.slice(0, 300)),
      recommendationsJson,
      followUps: params.message.followUps.slice(0, 5).map((s) => s.slice(0, 120)),
      toolsUsed: params.message.toolsUsed.slice(0, 10).map((s) => s.slice(0, 80)),
      chartJson,
      provider: params.message.provider,
      ...(params.message.notice ? { notice: params.message.notice.slice(0, 300) } : {}),
      createdAt: serverTimestamp(),
    });
    const updatePayload: Record<string, unknown> = {
      messageCount: Math.min(500, params.nextMessageCount),
      updatedAt: serverTimestamp(),
    };
    if (params.title) updatePayload.title = params.title.slice(0, 120);
    await updateDoc(doc(db, CONV_COLLECTION, params.conversationId), updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, msgPath);
  }
}

export async function deleteCopilotConversation(conversationId: string): Promise<void> {
  const convPath = `${CONV_COLLECTION}/${conversationId}`;
  try {
    // Delete child messages first while parent ownerUid still satisfies Master Gate rules.
    const msgs = await getDocs(
      query(collection(db, CONV_COLLECTION, conversationId, 'messages'), limit(MAX_MSG_LIST))
    );
    await Promise.all(
      msgs.docs.map((m) => deleteDoc(doc(db, CONV_COLLECTION, conversationId, 'messages', m.id)))
    );
    await deleteDoc(doc(db, CONV_COLLECTION, conversationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, convPath);
  }
}
