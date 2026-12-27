import { Router } from 'express';
import { detectSensitiveChatInput } from '../../../src/config/chatbotUi.ts';
import { findForbiddenPaymentFields } from '../../../src/config/security.ts';
import {
  type ShoppingHistoryTurn,
  type ShoppingLanguagePreference,
} from '../../../src/lib/shoppingAssistant.ts';
import { optionalAuth, requireAuth } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errors.ts';
import { createRateLimiter } from '../../middleware/rateLimit.ts';
import { auditStore } from '../audit/audit.store.ts';
import { generateAiReply } from './ai.provider.ts';
import { aiConfirmationStore, executeConfirmedAction } from './ai.tools.ts';

export const aiRouter = Router();

const aiRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 30, keyPrefix: 'ai-chat' });

function sanitizeHistory(raw: unknown): ShoppingHistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  const clean: ShoppingHistoryTurn[] = [];
  for (const item of raw.slice(-6)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') continue;
    const trimmed = content.trim().slice(0, 600);
    if (!trimmed) continue;
    clean.push({ role, content: trimmed });
  }
  return clean;
}

aiRouter.post('/ai/chat', aiRateLimit, optionalAuth, async (req, res, next) => {
  const forbidden = findForbiddenPaymentFields(req.body);
  if (forbidden.length > 0) {
    next(
      new AppError(
        400,
        'SENSITIVE_INPUT_BLOCKED',
        'Never share passwords, OTPs, card numbers, CVVs, or PINs with the AI assistant.',
        { rejectedFields: forbidden }
      )
    );
    return;
  }

  const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!rawMessage) {
    next(new AppError(400, 'VALIDATION_ERROR', 'A non-empty message is required.'));
    return;
  }
  if (rawMessage.length > 2000) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Message must be 2000 characters or fewer.'));
    return;
  }

  const sensitive = detectSensitiveChatInput(rawMessage);
  if (sensitive.blocked) {
    next(
      new AppError(
        400,
        'SENSITIVE_INPUT_BLOCKED',
        'Sensitive details detected. Remove OTPs, passwords, PINs, or card numbers before sending.',
        { reasons: sensitive.reasons }
      )
    );
    return;
  }

  const history = sanitizeHistory(req.body?.history);
  for (const turn of history) {
    const turnCheck = detectSensitiveChatInput(turn.content);
    if (turnCheck.blocked) {
      next(
        new AppError(
          400,
          'SENSITIVE_INPUT_BLOCKED',
          'Sensitive details detected in conversation history. Start a new chat and remove OTPs, passwords, PINs, or card numbers.',
          { reasons: turnCheck.reasons }
        )
      );
      return;
    }
  }

  const rawLang = req.body?.language;
  const language: ShoppingLanguagePreference =
    rawLang === 'en' || rawLang === 'hi' || rawLang === 'hinglish' ? rawLang : 'auto';

  try {
    const userContext = req.auth
      ? { userId: req.auth.userId, role: req.auth.role, email: req.auth.email }
      : null;

    // Never trust client-submitted catalogSnapshot; always ground from authoritative server catalogStore.
    const reply = await generateAiReply({
      message: rawMessage,
      user: userContext,
      language,
      history,
    });

    res.json({
      message: {
        id: `ai_${Date.now()}`,
        role: 'assistant',
        content: reply.content,
        phones: reply.phones,
        citations: reply.citations,
        comparison: reply.comparison ?? null,
        resaleEstimate: reply.resaleEstimate ?? null,
        orderStatuses: reply.orderStatuses ?? null,
        requiresAuth: reply.requiresAuth ?? false,
        actionRoute: reply.actionRoute ?? null,
        followUps: reply.followUps ?? [],
        language: reply.language ?? 'en',
        pendingConfirmation: reply.pendingConfirmation,
        createdAt: new Date().toISOString(),
      },
      provider: reply.provider,
      model: reply.model,
      notice: reply.notice ?? null,
    });
  } catch {
    next(
      new AppError(
        502,
        'AI_PROVIDER_ERROR',
        'The AI service is temporarily unavailable. Please try again or contact customer service.'
      )
    );
  }
});

aiRouter.post('/ai/confirm', requireAuth, (req, res, next) => {
  const confirmationId =
    typeof req.body?.confirmationId === 'string' ? req.body.confirmationId.trim() : '';
  const decision = req.body?.decision;

  if (!confirmationId || (decision !== 'confirmed' && decision !== 'cancelled')) {
    next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        'confirmationId and decision ("confirmed" or "cancelled") are required.'
      )
    );
    return;
  }

  const record = aiConfirmationStore.get(confirmationId);
  if (!record) {
    next(new AppError(404, 'CONFIRMATION_NOT_FOUND', 'Pending action was not found.'));
    return;
  }

  if (record.ownerUserId !== req.auth!.userId) {
    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'ownership_denied:ai_confirm',
      resourceType: 'ai_confirmation',
      resourceId: confirmationId,
      outcome: 'denied',
      requestId: req.requestId,
    });
    next(new AppError(403, 'FORBIDDEN', 'You can only confirm or cancel your own pending actions.'));
    return;
  }

  if (record.confirmation.status === 'expired') {
    next(new AppError(409, 'CONFIRMATION_EXPIRED', 'This pending action has expired. Please ask again.'));
    return;
  }
  if (record.confirmation.status !== 'pending') {
    next(
      new AppError(
        409,
        'CONFIRMATION_ALREADY_DECIDED',
        `This action was already ${record.confirmation.status}.`
      )
    );
    return;
  }

  if (decision === 'cancelled') {
    aiConfirmationStore.setStatus(confirmationId, 'cancelled');
    res.json({
      confirmation: { ...record.confirmation, status: 'cancelled' },
      summary: 'Action cancelled. No changes were made.',
    });
    return;
  }

  try {
    const executed = executeConfirmedAction(
      record,
      { userId: req.auth!.userId, role: req.auth!.role, email: req.auth!.email },
      req.requestId
    );
    aiConfirmationStore.setStatus(confirmationId, 'confirmed');
    res.json({
      confirmation: { ...record.confirmation, status: 'confirmed' },
      summary: executed.summary,
      result: executed.result,
    });
  } catch (err) {
    next(
      new AppError(
        409,
        'ACTION_FAILED',
        err instanceof Error ? err.message : 'Could not complete the requested action.'
      )
    );
  }
});
