import { Router } from 'express';
import { isPathAllowedForKnowledgeIndex } from '../../../src/config/security.ts';
import { requireAuth, requirePermission } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errors.ts';
import { createRateLimiter } from '../../middleware/rateLimit.ts';
import { auditStore } from '../audit/audit.store.ts';
import { containsSecretLikeMaterial, knowledgeStore } from './knowledge.service.ts';

export const knowledgeRouter = Router();

const knowledgeSearchLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  keyPrefix: 'knowledge-search',
});

const MAX_DOCUMENT_CHARS = 200_000;

knowledgeRouter.get(
  '/knowledge/documents',
  requireAuth,
  requirePermission('knowledge:manage'),
  (_req, res) => {
    const backend = knowledgeStore.getActiveBackend();
    res.json({
      items: knowledgeStore.listDocuments(),
      vectorBackend: backend.vectorBackend,
      embeddingProvider: backend.embeddingProvider,
    });
  }
);

knowledgeRouter.post(
  '/knowledge/documents',
  // Enforce path boundary guard BEFORE auth so blocked internal paths are always rejected immediately.
  (req, _res, next) => {
    const sourcePath =
      typeof req.body === 'object' && req.body !== null && 'sourcePath' in req.body
        ? String((req.body as { sourcePath: unknown }).sourcePath ?? '')
        : '';

    if (sourcePath && !isPathAllowedForKnowledgeIndex(sourcePath)) {
      next(
        new AppError(
          400,
          'FORBIDDEN_KNOWLEDGE_PATH',
          'Only approved .md or .txt documents inside knowledge/approved/ may be indexed.'
        )
      );
      return;
    }
    next();
  },
  requireAuth,
  requirePermission('knowledge:manage'),
  async (req, res, next) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const sourcePath = typeof body.sourcePath === 'string' ? body.sourcePath.trim() : '';
    const content = typeof body.content === 'string' ? body.content.trim() : '';

    if (!sourcePath || !isPathAllowedForKnowledgeIndex(sourcePath)) {
      next(
        new AppError(
          400,
          'FORBIDDEN_KNOWLEDGE_PATH',
          'Only approved .md or .txt documents inside knowledge/approved/ may be indexed.'
        )
      );
      return;
    }
    if (title.length < 3 || title.length > 160) {
      next(new AppError(400, 'VALIDATION_ERROR', 'title must be between 3 and 160 characters.'));
      return;
    }
    if (!content || content.length > MAX_DOCUMENT_CHARS) {
      next(
        new AppError(
          400,
          'VALIDATION_ERROR',
          `content is required and must be ${MAX_DOCUMENT_CHARS} characters or fewer.`
        )
      );
      return;
    }
    if (containsSecretLikeMaterial(content)) {
      next(
        new AppError(
          400,
          'SECRET_DETECTED',
          'Document appears to contain an API key or private key and cannot be indexed.'
        )
      );
      return;
    }

    try {
      const indexed = await knowledgeStore.indexDocument({
        title,
        sourcePath,
        content,
        uploadedBy: req.auth!.userId,
      });

      auditStore.record({
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'knowledge_document_indexed',
        resourceType: 'knowledge_document',
        resourceId: indexed.document.id,
        outcome: 'success',
        requestId: req.requestId,
      });

      res.status(201).json(indexed);
    } catch {
      next(
        new AppError(
          502,
          'KNOWLEDGE_INDEX_FAILED',
          'Could not generate embeddings or store vectors right now.'
        )
      );
    }
  }
);

knowledgeRouter.delete(
  '/knowledge/documents/:id',
  requireAuth,
  requirePermission('knowledge:manage'),
  async (req, res, next) => {
    try {
      const deleted = await knowledgeStore.deleteDocument(req.params.id);
      if (!deleted) {
        next(new AppError(404, 'NOT_FOUND', 'Knowledge document not found.'));
        return;
      }

      auditStore.record({
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'knowledge_document_deleted',
        resourceType: 'knowledge_document',
        resourceId: req.params.id,
        outcome: 'success',
        requestId: req.requestId,
      });

      res.json({ deleted: true, id: req.params.id });
    } catch {
      next(new AppError(502, 'KNOWLEDGE_DELETE_FAILED', 'Could not remove vectors right now.'));
    }
  }
);

knowledgeRouter.post('/knowledge/search', knowledgeSearchLimiter, async (req, res, next) => {
  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  if (!query || query.length > 500) {
    next(new AppError(400, 'VALIDATION_ERROR', 'query is required and must be 500 characters or fewer.'));
    return;
  }
  const topKRaw = Number(req.body?.topK ?? 3);
  const topK = Number.isInteger(topKRaw) ? Math.max(1, Math.min(6, topKRaw)) : 3;

  try {
    const result = await knowledgeStore.search(query, topK);
    res.json(result);
  } catch {
    next(new AppError(502, 'KNOWLEDGE_SEARCH_FAILED', 'Approved help search is temporarily unavailable.'));
  }
});
