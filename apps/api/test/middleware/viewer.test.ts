import type { AuthSession } from '@gmep-hej/core';
import {
  createInMemoryDependencies,
  makeAdminMember,
  makeApprovedMember,
  makeMember,
} from '@gmep-hej/core/test-support';
import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import type { AppEnv } from '../../src/app-env';
import type { AppConfig } from '../../src/deps';
import { encodeSession, sessionCookieName } from '../../src/middleware/session-cookie';
import { viewerMiddleware } from '../../src/middleware/viewer';

const config: AppConfig = { appOrigin: 'https://app.example.test', cookieSecure: true, sessionMaxAgeSeconds: 3600 };
const name = sessionCookieName(config);

function setup() {
  const deps = {
    ...createInMemoryDependencies({
      members: [makeMember(1), makeApprovedMember(2), makeAdminMember(3), makeMember(4, { status: 'rejected' })],
    }),
    config,
  };
  for (const n of [1, 2, 3, 4]) deps.auth.addAccount({ id: `member-${n}`, email: `member${n}@example.test`, password: 'password-1' });
  const app = new Hono<AppEnv>().use('*', viewerMiddleware(deps)).get('/whoami', (c) =>
    c.json({ viewer: c.get('viewer'), memberStatus: c.get('memberStatus'), session: c.get('session') }),
  );
  const request = (cookie?: string) => app.request('/whoami', { headers: cookie ? { cookie } : {} });
  const cookieOf = (session: AuthSession) => `${name}=${encodeSession(session)}`;
  return { deps, request, cookieOf };
}

describe('viewerMiddleware', () => {
  it('쿠키가 없으면 비로그인이고 쿠키를 건드리지 않는다', async () => {
    const { request } = setup();

    const res = await request();

    expect(await res.json()).toEqual({ viewer: { role: 'anon', memberId: null }, memberStatus: null, session: null });
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it.each([
    [1, 'pending', 'pending'],
    [2, 'approved', 'approved'],
    [3, 'admin', 'approved'],
    [4, 'pending', 'rejected'],
  ] as const)('회원 %i의 세션이면 역할 %s, 회원 상태 %s', async (n, role, status) => {
    const { deps, request, cookieOf } = setup();
    const session = deps.auth.createSession(`member-${n}`);

    const res = await request(cookieOf(session));

    expect(await res.json()).toEqual({ viewer: { role, memberId: `member-${n}` }, memberStatus: status, session });
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('손상된 쿠키는 비로그인으로 처리하고 쿠키를 삭제하며 인증 공급자를 호출하지 않는다', async () => {
    const { deps, request } = setup();
    const verify = vi.spyOn(deps.auth, 'verifySession');

    const res = await request(`${name}=%%%broken`);

    expect(await res.json()).toMatchObject({ viewer: { role: 'anon' } });
    expect(res.headers.get('set-cookie')).toMatch(new RegExp(`^${name}=; Max-Age=0`));
    expect(verify).not.toHaveBeenCalled();
  });

  it('무효 세션은 비로그인으로 처리하고 쿠키를 삭제한다', async () => {
    const { request, cookieOf } = setup();

    const res = await request(cookieOf({ token: 'expired' }));

    expect(await res.json()).toMatchObject({ viewer: { role: 'anon' } });
    expect(res.headers.get('set-cookie')).toMatch(new RegExp(`^${name}=; Max-Age=0`));
  });

  it('세션이 갱신되면 새 세션으로 쿠키를 다시 설정한다', async () => {
    const { deps, request, cookieOf } = setup();
    const old = deps.auth.createSession('member-2');
    const renewed = { token: 'renewed-token' };
    vi.spyOn(deps.auth, 'verifySession').mockResolvedValue({ accountId: 'member-2', session: renewed });

    const res = await request(cookieOf(old));

    expect(await res.json()).toMatchObject({ viewer: { role: 'approved' }, session: renewed });
    expect(res.headers.get('set-cookie')).toMatch(new RegExp(`^${name}=${encodeSession(renewed)};`));
  });

  it('인증 계정은 있지만 회원 행이 없으면 비로그인과 같게 취급한다', async () => {
    const { deps, request, cookieOf } = setup();
    deps.auth.addAccount({ id: 'account-only', email: 'orphan@example.test', password: 'password-1' });

    const res = await request(cookieOf(deps.auth.createSession('account-only')));

    expect(await res.json()).toMatchObject({ viewer: { role: 'anon', memberId: null }, memberStatus: null });
  });

  it('인증 공급자 호출이 실패하면 오류를 발생시킨다', async () => {
    const { deps, request, cookieOf } = setup();
    vi.spyOn(deps.auth, 'verifySession').mockRejectedValue(new Error('provider down'));

    const res = await request(cookieOf({ token: 'any' }));

    expect(res.status).toBe(500);
  });
});
