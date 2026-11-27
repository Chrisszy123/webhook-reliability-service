import express, { Application, NextFunction, Request, Response } from 'express';
import { config } from './config/env';
import { createWebhookRouter } from './routes/webhook.routes';
import { WebhookProcessorService } from './services/webhookProcessor.service';
import { WebhookController } from './controllers/webhook.controller';
import { logger } from './utils/logger';

export interface CreateAppOptions {
  processorService?: WebhookProcessorService;
}

export function createApp(options: CreateAppOptions = {}): Application {
  const app = express();

  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      instanceId: config.instanceId,
      timestamp: new Date().toISOString()
    });
  });

  const controller = new WebhookController(options.processorService);
  app.use('/api/webhooks', createWebhookRouter(controller));

  // 404 handler
  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not Found' });
  });

  // Central error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    logger.error('Request failed with unhandled exception', { error: err.message });
    res.status(500).json({
      error: 'Internal Server Error',
      message: config.nodeEnv === 'production' ? undefined : err.message
    });
  });

  return app;
}