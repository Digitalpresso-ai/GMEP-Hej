import { healthResponseSchema } from '@gmep-hej/contracts';
import { Hono } from 'hono';

export function createHealthRoutes() {
  return new Hono().get('/health', (c) => c.json(healthResponseSchema.parse({ status: 'ok' })));
}
