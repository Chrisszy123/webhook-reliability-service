import { config } from '../config/env';
import { IWebhookEvent, WebhookEvent } from '../models/webhookEvent.model';
import { logger } from '../utils/logger';
import { ExternalSideEffectClient } from './externalClient';

export interface IncomingWebhookInput {
  eventId: string;
  eventType: string;
  payload: Record<string, unknown>;
  receivedAt?: Date;
}

export interface ProcessWebhookOptions {
  simulateCrashBeforeSave?: boolean;
}

export interface ProcessWebhookResult {
  event: IWebhookEvent;
  outcome: 'PROCESSED' | 'DUPLICATE_IGNORED' | 'FAILED';
  message: string;
}

export class WebhookProcessorService {
  private readonly externalClient: ExternalSideEffectClient;

  constructor(externalClient = new ExternalSideEffectClient()) {
    this.externalClient = externalClient;
  }

  /**
   * Current baseline webhook ingestion and processing flow.
   *
   * Known historical quirks:
   * - Performs a check-then-insert lookup before persisting the incoming event.
   * - Only ignores duplicates if an existing record is already marked COMPLETED.
   * - Dispatches the downstream HTTP call inline before updating final status.
   */
  async processIncomingWebhook(
    input: IncomingWebhookInput,
    options: ProcessWebhookOptions = {}
  ): Promise<ProcessWebhookResult> {
    const existing = await WebhookEvent.findOne({ eventId: input.eventId });

    if (existing && existing.status === 'COMPLETED') {
      logger.info('Skipping already completed webhook event', {
        eventId: input.eventId,
        existingId: existing._id
      });
      return {
        event: existing,
        outcome: 'DUPLICATE_IGNORED',
        message: 'Event already processed'
      };
    }

    // Check-then-insert: creates a new document if none exists (or even if one is still PROCESSING/FAILED)
    let eventDoc = existing;
    if (!eventDoc) {
      eventDoc = new WebhookEvent({
        eventId: input.eventId,
        eventType: input.eventType,
        payload: input.payload,
        receivedAt: input.receivedAt || new Date(),
        status: 'RECEIVED',
        attempts: 0
      });
      await eventDoc.save();
    }

    eventDoc.status = 'PROCESSING';
    eventDoc.attempts += 1;
    eventDoc.processedByInstance = config.instanceId;
    await eventDoc.save();

    try {
      const sideEffectResult = await this.externalClient.dispatchSideEffect({
        eventId: eventDoc.eventId,
        eventType: eventDoc.eventType,
        payload: eventDoc.payload
      });

      // Simulate process crash after downstream side effect succeeded but before DB state is updated
      if (options.simulateCrashBeforeSave || config.simulateCrashBeforeSave) {
        logger.error('Simulated process crash after external call succeeded', {
          eventId: eventDoc.eventId,
          referenceId: sideEffectResult.referenceId
        });
        throw new Error('Simulated crash after external side effect accepted');
      }

      eventDoc.status = 'COMPLETED';
      eventDoc.externalReferenceId = sideEffectResult.referenceId;
      eventDoc.completedAt = new Date();
      eventDoc.lastError = undefined;
      await eventDoc.save();

      logger.info('Webhook event processed successfully', {
        eventId: eventDoc.eventId,
        referenceId: sideEffectResult.referenceId
      });

      return {
        event: eventDoc,
        outcome: 'PROCESSED',
        message: 'Event processed successfully'
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown processing error';

      // If this was a simulated crash, leave status stuck in PROCESSING to mimic abrupt termination
      if (errorMessage.includes('Simulated crash')) {
        throw error;
      }

      eventDoc.status = 'FAILED';
      eventDoc.lastError = errorMessage;
      await eventDoc.save();

      logger.error('Webhook event processing failed', {
        eventId: eventDoc.eventId,
        attempts: eventDoc.attempts,
        error: errorMessage
      });

      return {
        event: eventDoc,
        outcome: 'FAILED',
        message: errorMessage
      };
    }
  }

  async getEventById(eventId: string): Promise<IWebhookEvent | null> {
    return WebhookEvent.findOne({ eventId }).sort({ createdAt: -1 });
  }

  async listEvents(limit = 50): Promise<IWebhookEvent[]> {
    return WebhookEvent.find().sort({ createdAt: -1 }).limit(limit);
  }
}