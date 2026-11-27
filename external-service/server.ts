import crypto from 'crypto';
import express, { Request, Response } from 'express';

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = parseInt(process.env.EXTERNAL_PORT || '4000', 10);
const SIMULATED_LATENCY_MS = parseInt(process.env.SIMULATED_LATENCY_MS || '25', 10);

interface RecordedEffect {
  referenceId: string;
  eventId: string;
  eventType: string;
  idempotencyKey?: string;
  acceptedAt: string;
  callerInstance?: string;
}

const idempotencyStore = new Map<string, RecordedEffect>();
const acceptedEffects: RecordedEffect[] = [];
let totalRequestsReceived = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    service: 'simulated-external-service',
    timestamp: new Date().toISOString()
  });
});

app.post('/api/effects', async (req: Request, res: Response) => {
  totalRequestsReceived += 1;

  if (SIMULATED_LATENCY_MS > 0) {
    await sleep(SIMULATED_LATENCY_MS);
  }

  const { eventId, eventType, payload } = req.body || {};
  if (!eventId || !eventType || !payload) {
    res.status(400).json({ error: 'Missing required fields: eventId, eventType, payload' });
    return;
  }

  const idempotencyKey = req.header('Idempotency-Key')?.trim();
  const callerInstance = req.header('X-Caller-Instance');

  // If Idempotency-Key is supplied and already seen, return original response without counting a new side effect
  if (idempotencyKey && idempotencyStore.has(idempotencyKey)) {
    const existing = idempotencyStore.get(idempotencyKey)!;
    res.status(200).json({
      accepted: true,
      referenceId: existing.referenceId,
      duplicate: true
    });
    return;
  }

  const effect: RecordedEffect = {
    referenceId: `ext_${crypto.randomUUID()}`,
    eventId,
    eventType,
    idempotencyKey: idempotencyKey || undefined,
    acceptedAt: new Date().toISOString(),
    callerInstance
  };

  acceptedEffects.push(effect);
  if (idempotencyKey) {
    idempotencyStore.set(idempotencyKey, effect);
  }

  res.status(201).json({
    accepted: true,
    referenceId: effect.referenceId,
    duplicate: false
  });
});

app.get('/api/stats', (_req: Request, res: Response) => {
  const byEventId: Record<string, number> = {};
  for (const item of acceptedEffects) {
    byEventId[item.eventId] = (byEventId[item.eventId] || 0) + 1;
  }

  res.status(200).json({
    totalRequestsReceived,
    acceptedCount: acceptedEffects.length,
    uniqueIdempotencyKeys: idempotencyStore.size,
    byEventId,
    recentEffects: acceptedEffects.slice(-25)
  });
});

app.post('/api/reset', (_req: Request, res: Response) => {
  idempotencyStore.clear();
  acceptedEffects.length = 0;
  totalRequestsReceived = 0;

  res.status(200).json({
    status: 'reset',
    acceptedCount: 0
  });
});

app.listen(PORT, () => {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'INFO',
      service: 'simulated-external-service',
      message: `Listening on port ${PORT}`
    })
  );
});