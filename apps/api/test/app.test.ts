import { errorBodySchema } from '@gmep-hej/contracts';
import { describe, expect, it } from 'vitest';
import { createTestApi } from './support';

describe('createApp: 미들웨어 연결', () => {
  it.each(['/api/health', '/api/me', '/api/nowhere', '/outside'])('%s 응답에 보안 헤더를 넣는다', async (path) => {
    const t = createTestApi();

    const res = await t.app.request(path);

    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it.each(['/api/nowhere', '/outside'])('없는 경로 %s는 오류 본문 형식의 404', async (path) => {
    const t = createTestApi();

    const res = await t.app.request(path);

    expect(res.status).toBe(404);
    expect(errorBodySchema.parse(await res.json()).code).toBe('not_found');
  });

  it('Origin이 다른 변경 요청은 경로를 찾기 전에 403으로 거부한다', async () => {
    const t = createTestApi();

    const cross = await t.request('admin', 'POST', '/api/me', { origin: 'https://evil.example.test' });
    const missing = await t.request('admin', 'POST', '/api/nowhere', { origin: null });

    expect(cross.status).toBe(403);
    expect(missing.status).toBe(403);
    expect(await cross.json()).toEqual({ code: 'forbidden', message: '허용되지 않은 출처의 요청입니다.' });
  });

  it('무효 세션 쿠키가 붙은 요청은 공개 경로에서도 쿠키를 삭제한다', async () => {
    const t = createTestApi();

    const res = await t.app.request('/api/health', { headers: { cookie: '__Host-hej_session=broken!' } });

    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toMatch(/^__Host-hej_session=; Max-Age=0/);
  });
});
