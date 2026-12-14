import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import type { AppConfig } from '../../src/deps';
import {
  clearSessionCookie,
  decodeSession,
  encodeSession,
  readSessionCookie,
  sessionCookieName,
  writeSessionCookie,
} from '../../src/middleware/session-cookie';

const secureConfig: AppConfig = { appOrigin: 'https://app.example.test', cookieSecure: true, sessionMaxAgeSeconds: 3600 };
const localConfig: AppConfig = { appOrigin: 'http://localhost:5173', cookieSecure: false, sessionMaxAgeSeconds: 3600 };

describe('encodeSession / decodeSession', () => {
  it('인코딩한 세션을 같은 값으로 되돌린다', () => {
    const session = { access: 'a.b.c', refresh: '한글-값 포함' };

    expect(decodeSession(encodeSession(session))).toEqual(session);
  });

  it.each([
    ['빈 문자열', ''],
    ['base64url 밖의 문자', 'abc$def'],
    ['JSON이 아닌 값', Buffer.from('not json').toString('base64url')],
    ['배열', Buffer.from('["a"]').toString('base64url')],
    ['빈 객체', Buffer.from('{}').toString('base64url')],
    ['문자열이 아닌 값', Buffer.from('{"token":1}').toString('base64url')],
    ['너무 긴 값', 'a'.repeat(5000)],
  ])('%s이면 null', (_label, value) => {
    expect(decodeSession(value)).toBeNull();
  });
});

describe('세션 쿠키 읽기·쓰기', () => {
  function appFor(config: AppConfig) {
    return new Hono()
      .get('/read', (c) => c.json(readSessionCookie(c, config)))
      .get('/write', (c) => {
        writeSessionCookie(c, config, { token: 'session-1' });
        return c.body(null, 204);
      })
      .get('/write-large', (c) => {
        writeSessionCookie(c, config, { token: 'x'.repeat(4000) });
        return c.body(null, 204);
      })
      .get('/clear', (c) => {
        clearSessionCookie(c, config);
        return c.body(null, 204);
      });
  }

  it('Secure 설정이면 __Host- 이름과 HttpOnly, Secure, SameSite=Lax, Path=/, Max-Age 속성으로 저장한다', async () => {
    const res = await appFor(secureConfig).request('/write');
    const header = res.headers.get('set-cookie') ?? '';

    expect(header.startsWith(`__Host-hej_session=${encodeSession({ token: 'session-1' })};`)).toBe(true);
    expect(header).toContain('HttpOnly');
    expect(header).toContain('Secure');
    expect(header).toContain('SameSite=Lax');
    expect(header).toContain('Path=/');
    expect(header).toContain('Max-Age=3600');
  });

  it('Secure를 끈 설정이면 접두어와 Secure 속성이 없다', async () => {
    const res = await appFor(localConfig).request('/write');
    const header = res.headers.get('set-cookie') ?? '';

    expect(sessionCookieName(localConfig)).toBe('hej_session');
    expect(header.startsWith('hej_session=')).toBe(true);
    expect(header).not.toContain('Secure');
    expect(header).toContain('HttpOnly');
  });

  it('브라우저가 저장하지 못할 만큼 큰 세션은 저장하지 않고 오류를 발생시킨다', async () => {
    const res = await appFor(secureConfig).request('/write-large');

    expect(res.status).toBe(500);
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('삭제는 Max-Age=0으로 같은 이름의 쿠키를 덮어쓴다', async () => {
    const res = await appFor(secureConfig).request('/clear');

    expect(res.headers.get('set-cookie')).toMatch(/^__Host-hej_session=; Max-Age=0;/);
  });

  it('쿠키가 없으면 none, 형식이 틀리면 malformed, 맞으면 세션을 돌려준다', async () => {
    const app = appFor(secureConfig);
    const read = async (cookie?: string) =>
      (await app.request('/read', { headers: cookie ? { cookie } : {} })).json();

    expect(await read()).toEqual({ kind: 'none' });
    expect(await read('__Host-hej_session=broken!')).toEqual({ kind: 'malformed' });
    expect(await read(`__Host-hej_session=${encodeSession({ token: 's' })}`)).toEqual({
      kind: 'present',
      session: { token: 's' },
    });
    // 접두어 없는 이름은 Secure 설정에서 읽지 않는다.
    expect(await read(`hej_session=${encodeSession({ token: 's' })}`)).toEqual({ kind: 'none' });
  });
});
