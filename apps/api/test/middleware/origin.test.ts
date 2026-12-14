import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { createErrorHandler } from '../../src/middleware/errors';
import { originCheck } from '../../src/middleware/origin';

const appOrigin = 'https://app.example.test';
const app = new Hono()
  .use('*', originCheck({ appOrigin }))
  .on(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], '/target', (c) => c.json({ reached: true }))
  .onError(createErrorHandler({ error: () => {} }));

describe('originCheck', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('%s: Origin이 서비스 주소와 같으면 통과한다', async (method) => {
    const res = await app.request('/target', { method, headers: { origin: appOrigin } });

    expect(res.status).toBe(200);
  });

  it.each([
    ['다른 사이트', 'https://evil.example.test'],
    ['다른 스킴', 'http://app.example.test'],
    ['다른 포트', 'https://app.example.test:8443'],
    ['null', 'null'],
  ])('POST: Origin이 %s이면 핸들러를 실행하지 않고 403', async (_label, origin) => {
    const res = await app.request('/target', { method: 'POST', headers: { origin } });

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ code: 'forbidden', message: '허용되지 않은 출처의 요청입니다.' });
  });

  it('Origin이 없는 변경 요청도 403', async () => {
    const res = await app.request('/target', { method: 'DELETE' });

    expect(res.status).toBe(403);
  });

  it('GET은 Origin과 관계없이 통과한다', async () => {
    expect((await app.request('/target')).status).toBe(200);
    expect((await app.request('/target', { headers: { origin: 'https://evil.example.test' } })).status).toBe(200);
  });
});
