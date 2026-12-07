import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import type { Knex } from 'knex';
import { z } from 'zod';
import type { AnalystQueryResult, ApiSuccessResponse, SchemaOverview } from '@analyst/shared';
import type { AppEnv } from '../config/env.js';
import { answerNaturalLanguageQuestion, getSchemaOverview } from '../services/analystService.js';
import { resolveActiveAiProvider } from '../services/llmEngine.js';

const queryRequestSchema = z.object({
  question: z
    .string({ required_error: 'A natural-language question is required.' })
    .trim()
    .min(3, 'Please enter at least 3 characters.')
    .max(500, 'Questions must be 500 characters or fewer.')
});

export function createApiRouter(db: Knex, appEnv: AppEnv): Router {
  const router = Router();

  const queryRateLimiter = rateLimit({
    windowMs: appEnv.RATE_LIMIT_WINDOW_MS,
    max: appEnv.RATE_LIMIT_MAX_REQUESTS,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many analytical queries in a short period. Please wait a moment and try again.'
        },
        meta: {
          requestId: String(res.locals.requestId ?? ''),
          timestamp: new Date().toISOString()
        }
      });
    }
  });

  router.get('/health', async (_req, res, next) => {
    try {
      await db.raw('SELECT 1 AS ok');
      const payload: ApiSuccessResponse<{
        status: 'ok';
        databaseClient: 'sqlite3' | 'pg';
        aiEngine: 'openai' | 'gemini' | 'deterministic';
      }> = {
        success: true,
        data: {
          status: 'ok',
          databaseClient: appEnv.DB_CLIENT,
          aiEngine: resolveActiveAiProvider(appEnv)
        },
        meta: {
          requestId: String(res.locals.requestId ?? ''),
          timestamp: new Date().toISOString()
        }
      };
      res.json(payload);
    } catch (error) {
      next(error);
    }
  });

  router.get('/schema', async (_req, res, next) => {
    try {
      const overview = await getSchemaOverview(db, appEnv);
      const payload: ApiSuccessResponse<SchemaOverview> = {
        success: true,
        data: overview,
        meta: {
          requestId: String(res.locals.requestId ?? ''),
          timestamp: new Date().toISOString()
        }
      };
      res.json(payload);
    } catch (error) {
      next(error);
    }
  });

  router.post('/query', queryRateLimiter, async (req, res, next) => {
    try {
      const { question } = queryRequestSchema.parse(req.body);
      const result = await answerNaturalLanguageQuestion({
        question,
        db,
        appEnv
      });

      const payload: ApiSuccessResponse<AnalystQueryResult> = {
        success: true,
        data: result,
        meta: {
          requestId: String(res.locals.requestId ?? ''),
          timestamp: new Date().toISOString()
        }
      };
      res.json(payload);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
