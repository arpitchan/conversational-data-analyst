import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Knex } from 'knex';
import type { AppEnv } from './config/env.js';
import {
  attachRequestId,
  globalErrorHandler,
  notFoundHandler
} from './middleware/errorHandler.js';
import { createApiRouter } from './routes/api.js';

export function createApp(db: Knex, appEnv: AppEnv): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());

  const allowedOrigins = appEnv.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: allowedOrigins.length === 1 && allowedOrigins[0] === '*' ? true : allowedOrigins,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-Request-Id']
    })
  );

  app.use(express.json({ limit: '64kb' }));
  app.use(attachRequestId);

  app.use('/api', createApiRouter(db, appEnv));

  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return app;
}
