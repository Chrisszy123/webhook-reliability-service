import { AddressInfo } from 'net';
import express, { Express } from 'express';
import { Server } from 'http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { WebhookEvent } from '../src/models/webhookEvent.model';
import { ExternalSideEffectClient } from '../src/services/externalClient';
import { WebhookProcessorService } from '../src/services/webhookProcessor.service';

describe('Webhook Service - Baseline Sequential Behavior', () => {
  let mongoServer: MongoMemoryServer;
  let mockExternalApp: Express;
  let mockExternalServer: Server;
  let mockExternalUrl: string;
  let acceptedEffectsCount: number;
  let app: Express;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    mockExternalApp = express();
    mockExternalApp.use(express.json());
    mockExternalApp.post('/api/effects', (req, res) => {
      acceptedEffectsCount += 1;
      res.status(201).json({
        accepted: true,
        referenceId: `ref_${req.body.eventId}_${acceptedEffectsCount}`
      });
    });

    await new Promise<void>((resolve) => {
      mockExternalServer = mockExternalApp.listen(0, () => {
        const address = mockExternalServer.address() as AddressInfo;
        mockExternalUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });

    const externalClient = new ExternalSideEffectClient(mockExternalUrl, 2000);
    const processorService = new WebhookProcessorService(externalClient);
    app = createApp({ processorService });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
    await new Promise<void>((resolve) => mockExternalServer.close(() => resolve()));
  });

  beforeEach(async () => {
    acceptedEffectsCount = 0;
    await WebhookEvent.deleteMany({});
  });

  it('responds to GET /health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('returns 400 when required fields are missing', async () => {
    const res = await request(app)
      .post('/api/webhooks')
      .send({ eventId: 'evt-invalid' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  it('processes a valid webhook event and triggers external side effect', async () => {
    const payload = {
      eventId: 'evt-1001',
      eventType: 'payment.succeeded',
      payload: { amount: 4900, currency: 'USD' },
      timestamp: '2026-01-15T10:00:00.000Z'
    };

    const res = await request(app).post('/api/webhooks').send(payload);

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('COMPLETED');
    expect(res.body.outcome).toBe('PROCESSED');
    expect(res.body.externalReferenceId).toBe('ref_evt-1001_1');
    expect(acceptedEffectsCount).toBe(1);

    const statusRes = await request(app).get('/api/webhooks/evt-1001');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.status).toBe('COMPLETED');
  });

  it('ignores sequential duplicate delivery of an already completed event', async () => {
    const payload = {
      eventId: 'evt-1002',
      eventType: 'order.created',
      payload: { orderId: 'ord-55' }
    };

    const firstRes = await request(app).post('/api/webhooks').send(payload);
    expect(firstRes.status).toBe(201);
    expect(acceptedEffectsCount).toBe(1);

    const secondRes = await request(app).post('/api/webhooks').send(payload);
    expect(secondRes.status).toBe(200);
    expect(secondRes.body.outcome).toBe('DUPLICATE_IGNORED');
    expect(acceptedEffectsCount).toBe(1);
  });
});