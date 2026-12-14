import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { createErrorHandler, notFoundHandler } from '../../src/middleware/errors';
import { securityHeaders } from '../../src/middleware/security-headers';

const app = new Hono()
  .use('*', securityHeaders)
  .get('/ok', (c) => c.json({ ok: true }))
  .get('/boom', () => {
    throw new Error('boom');
  })
  .onError(createErrorHandler({ error: () => {} }))
  .notFound(notFoundHandler);

describe('securityHeaders', () => {
  it.each(['/ok', '/boom', '/nowhere'])('%s 응답에 보안 헤더를 넣는다', async (path) => {
    const res = await app.request(path);

    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});
