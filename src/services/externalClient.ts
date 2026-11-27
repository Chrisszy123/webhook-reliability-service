import { config } from '../config/env';
import { logger } from '../utils/logger';

export interface SideEffectRequest {
  eventId: string;
  eventType: string;
  payload: Record<string, unknown>;
}

export interface SideEffectResponse {
  accepted: boolean;
  referenceId: string;
  duplicate?: boolean;
}

export class ExternalServiceError extends Error {
  public readonly statusCode?: number;
  public readonly retryable: boolean;

  constructor(message: string, statusCode?: number, retryable = true) {
    super(message);
    this.name = 'ExternalServiceError';
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}

export class ExternalSideEffectClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(baseUrl = config.externalServiceUrl, timeoutMs = config.externalServiceTimeoutMs) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.timeoutMs = timeoutMs;
  }

  /**
   * Dispatches a side effect to the downstream service.
   * Note: Downstream supports an `Idempotency-Key` request header,
   * though this client currently only passes basic JSON headers.
   */
  async dispatchSideEffect(request: SideEffectRequest): Promise<SideEffectResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/api/effects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Caller-Instance': config.instanceId
        },
        body: JSON.stringify({
          eventId: request.eventId,
          eventType: request.eventType,
          payload: request.payload
        }),
        signal: controller.signal
      });

      if (!response.ok) {
        const errorText = await response.text();
        const retryable = response.status >= 500 || response.status === 429;
        throw new ExternalServiceError(
          `External service returned HTTP ${response.status}: ${errorText}`,
          response.status,
          retryable
        );
      }

      const data = (await response.json()) as SideEffectResponse;
      return data;
    } catch (error) {
      if (error instanceof ExternalServiceError) {
        throw error;
      }

      const message = error instanceof Error ? error.message : 'Unknown network error';
      logger.error('Failed calling external side-effect service', {
        eventId: request.eventId,
        error: message
      });
      throw new ExternalServiceError(`Network/timeout error calling external service: ${message}`);
    } finally {
      clearTimeout(timer);
    }
  }
}