import { Router } from 'express';
import { WebhookController } from '../controllers/webhook.controller';

export function createWebhookRouter(controller = new WebhookController()): Router {
  const router = Router();

  router.post('/', controller.receiveWebhook);
  router.get('/', controller.listWebhooks);
  router.get('/:eventId', controller.getWebhookStatus);

  return router;
}