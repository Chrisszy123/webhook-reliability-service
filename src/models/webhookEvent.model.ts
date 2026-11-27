import mongoose, { Document, Schema } from 'mongoose';

export type WebhookProcessingStatus = 'RECEIVED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface IWebhookEvent extends Document {
  eventId: string;
  eventType: string;
  payload: Record<string, unknown>;
  receivedAt: Date;
  status: WebhookProcessingStatus;
  attempts: number;
  lastError?: string;
  processedByInstance?: string;
  completedAt?: Date;
  externalReferenceId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WebhookEventSchema = new Schema<IWebhookEvent>(
  {
    eventId: {
      type: String,
      required: true,
      index: true // Non-unique index added in an earlier performance ticket
    },
    eventType: {
      type: String,
      required: true
    },
    payload: {
      type: Schema.Types.Mixed,
      required: true
    },
    receivedAt: {
      type: Date,
      required: true,
      default: Date.now
    },
    status: {
      type: String,
      enum: ['RECEIVED', 'PROCESSING', 'COMPLETED', 'FAILED'],
      default: 'RECEIVED',
      required: true
    },
    attempts: {
      type: Number,
      default: 0,
      required: true
    },
    lastError: {
      type: String
    },
    processedByInstance: {
      type: String
    },
    completedAt: {
      type: Date
    },
    externalReferenceId: {
      type: String
    }
  },
  {
    timestamps: true,
    collection: 'webhook_events'
  }
);

export const WebhookEvent = mongoose.model<IWebhookEvent>('WebhookEvent', WebhookEventSchema);