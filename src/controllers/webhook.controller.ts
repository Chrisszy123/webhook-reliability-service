import { NextFunction, Request, Response } from 'express';
import { WebhookProcessorService } from '../services/webhookProcessor.service';
import { logger } from '../utils/logger';

export class WebhookController {
  private readonly processorService: WebhookProcessorService;

  constructor(processorService = new WebhookProcessorService()) {
    this.processorService = processorService;
  }

  receiveWebhook = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { eventId, eventType, payload, timestamp } = req.body || {};

      if (!eventId || typeof eventId !== 'string') {
        res.status(400).json({ error: 'Invalid or missing eventId' });
        return;
      }

      if (!eventType || typeof eventType !== 'string') {
        res.status(400).json({ error: 'Invalid or missing eventType' });
        return;
      }

      if (payload === undefined || payload === null || typeof payload !== 'object') {
        res.status(400).json({ error: 'Invalid or missing payload object' });
        return;
      }

      const receivedAt = timestamp ? new Date(timestamp) : new Date();
      if (Number.isNaN(receivedAt.getTime())) {
        res.status(400).json({ error: 'Invalid timestamp format' });
        return;
      }

      const simulateCrashBeforeSave = req.header('x-simulate-crash') === 'true';

      const result = await this.processorService.processIncomingWebhook(
        {
          eventId: eventId.trim(),
          eventType: eventType.trim(),
          payload,
          receivedAt
        },
        { simulateCrashBeforeSave }
      );

      if (result.outcome === 'FAILED') {
        res.status(502).json({
          status: result.event.status,
          eventId: result.event.eventId,
          attempts: result.event.attempts,
          error: result.message
        });
        return;
      }

      const statusCode = result.outcome === 'DUPLICATE_IGNORED' ? 200 : 201;
      res.status(statusCode).json({
        status: result.event.status,
        outcome: result.outcome,
        eventId: result.event.eventId,
        externalReferenceId: result.event.externalReferenceId,
        attempts: result.event.attempts
      });
    } catch (error) {
      logger.error('Unhandled error in receiveWebhook controller', {
        error: error instanceof Error ? error.message : String(error)
      });
      next(error);
    }
  };

  getWebhookStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { eventId } = req.params;
      const event = await this.processorService.getEventById(eventId);

      if (!event) {
        res.status(404).json({ error: 'Webhook event not found' });
        return;
      }

      res.status(200).json({
        eventId: event.eventId,
        eventType: event.eventType,
        status: event.status,
        attempts: event.attempts,
        externalReferenceId: event.externalReferenceId,
        processedByInstance: event.processedByInstance,
        receivedAt: event.receivedAt,
        completedAt: event.completedAt,
        lastError: event.lastError
      });
    } catch (error) {
      next(error);
    }
  };

  listWebhooks = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const limitParam = parseInt(String(req.query.limit || '50'), 10);
      const limit = Number.isNaN(limitParam) ? 50 : Math.min(Math.max(limitParam, 1), 200);
      const events = await this.processorService.listEvents(limit);

      res.status(200).json({
        count: events.length,
        events
      });
    } catch (error) {
      next(error);
    }
  };
}