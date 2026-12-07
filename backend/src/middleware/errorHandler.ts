import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import type { ApiErrorResponse } from '@analyst/shared';
import { AppError } from '../utils/errors.js';

export function attachRequestId(req: Request, res: Response, next: NextFunction): void {
  const requestId = req.header('x-request-id') ?? crypto.randomUUID();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

export function notFoundHandler(_req: Request, res: Response): void {
  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: 'VALIDATION_ERROR',
      message: 'The requested API endpoint does not exist.'
    },
    meta: {
      requestId: String(res.locals.requestId ?? crypto.randomUUID()),
      timestamp: new Date().toISOString()
    }
  };
  res.status(404).json(payload);
}

export function globalErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = String(res.locals.requestId ?? crypto.randomUUID());
  const timestamp = new Date().toISOString();

  if (err instanceof ZodError) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload.',
        details: err.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
      },
      meta: { requestId, timestamp }
    };
    res.status(400).json(payload);
    return;
  }

  if (err instanceof AppError) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        suggestions: err.suggestions
      },
      meta: { requestId, timestamp }
    };
    res.status(err.statusCode).json(payload);
    return;
  }

  // Handle malformed JSON body from express.json()
  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: string }).type === 'entity.parse.failed'
  ) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Malformed JSON in request body.'
      },
      meta: { requestId, timestamp }
    };
    res.status(400).json(payload);
    return;
  }

  // Never leak stack traces or internal DB details to client
  if (process.env.NODE_ENV !== 'test') {
    console.error(`[${requestId}] Unhandled server error:`, err);
  }

  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected technical error occurred while processing your request.'
    },
    meta: { requestId, timestamp }
  };
  res.status(500).json(payload);
}
