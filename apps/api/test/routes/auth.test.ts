import { MESSAGES, errorBodySchema, loginResponseSchema, signupResponseSchema } from '@gmep-hej/contracts';
import type { AuthSession } from '@gmep-hej/core';
import { describe, expect, it, vi } from 'vitest';
import { encodeSession, sessionCookieName } from '../../src/middleware/session-cookie';
import { createTestApi, roleMembers, testConfig, testPassword, type TestApi } from '../support';

const cookieName = sessionCookieName(testConfig);

const signupBody = {
  name: '가입자',
  cohortId: 'cohort-2',
  email: 'Newcomer@Example.test',
  password: 'new-password-1',
  consent: true,
  company: '  가짜회사  ',
  phone: '',
};

/** 응답의 세션 쿠키 값. 설정하지 않았으면 undefined, 삭제했으면 ''. */
function sessionCookieOf(res: Response): string | undefined {
  const header = res.headers.getSetCookie().findLast((line) => line.startsWith(`${cookieName}=`));
  return header?.slice(cookieName.length + 1).split(';')[0];
}

function cookieHeader(session: AuthSession): string {
  return `${cookieName}=${encodeSession(session)}`;
}

/** 원하는 쿠키를 그대로 붙여 보낸다(역할 대신 세션을 직접 고를 때). */
function send(t: TestApi, method: 'GET' | 'POST', path: string, cookie?: string): Promise<Response> {
  const headers: Record<string, string> = {};
  if (cookie !== undefined) headers.cookie = cookie;
  if (method !== 'GET') headers.origin = testConfig.appOrigin;
  return Promise.resolve(t.app.request(path, { method, headers }));
}

async function errorOf(res: Response) {
  return errorBodySchema.parse(await res.json());
}

describe('POST /api/auth/signup', () => {
  it('승인 대기 회원을 만들고 201과 세션 쿠키를 돌려준다', async () => {
    const t = createTestApi();

    const res = await t.request('anon', 'POST', '/api/auth/signup', { body: signupBody });
    const body = signupResponseSchema.parse(await res.json());

    expect(res.status).toBe(201);
    expect(body.status).toBe('pending');
    const saved = await t.deps.members.findById(body.memberId);
    expect(saved).toMatchObject({ email: 'newcomer@example.test', company: '가짜회사', cohortId: 'cohort-2' });
    expect(saved).not.toHaveProperty('phone');

    const cookie = sessionCookieOf(res);
    expect(cookie).toBeTruthy();
    expect(res.headers.getSetCookie().join('\n')).toMatch(/HttpOnly/);
    const me = await t.app.request('/api/me', { headers: { cookie: `${cookieName}=${cookie}` } });
    expect(await me.json()).toEqual({ role: 'pending', memberId: body.memberId, status: 'pending', name: '가입자' });
  });

  it('입력 오류는 칸별 한국어 문구와 함께 422이고 계정을 만들지 않는다', async () => {
    const t = createTestApi();
    const signUp = vi.spyOn(t.deps.auth, 'signUp');

    const res = await t.request('anon', 'POST', '/api/auth/signup', {
      body: { ...signupBody, name: undefined, email: 'not-an-email', password: 'short', consent: false },
    });

    expect(res.status).toBe(422);
    expect((await errorOf(res)).fields).toMatchObject({
      name: MESSAGES.required,
      email: MESSAGES.email,
      password: MESSAGES.password,
      consent: MESSAGES.consent,
    });
    expect(signUp).not.toHaveBeenCalled();
  });

  it('없는 기수는 cohortId 칸 오류로 422', async () => {
    const t = createTestApi();

    const res = await t.request('anon', 'POST', '/api/auth/signup', { body: { ...signupBody, cohortId: 'cohort-x' } });

    expect(res.status).toBe(422);
    expect((await errorOf(res)).fields).toEqual({ cohortId: '기수를 다시 선택해 주세요.' });
  });

  it('이미 가입한 이메일은 409이고 쿠키를 설정하지 않는다', async () => {
    const t = createTestApi();

    const res = await t.request('anon', 'POST', '/api/auth/signup', {
      body: { ...signupBody, email: roleMembers.approved.email.toUpperCase() },
    });

    expect(res.status).toBe(409);
    expect(await errorOf(res)).toEqual({ code: 'conflict', message: '이미 가입한 이메일입니다.' });
    expect(sessionCookieOf(res)).toBeUndefined();
  });

  it('본문이 JSON이 아니면 422', async () => {
    const t = createTestApi();

    const res = await t.app.request('/api/auth/signup', {
      method: 'POST',
      headers: { origin: testConfig.appOrigin, 'content-type': 'application/json' },
      body: '{broken',
    });

    expect(res.status).toBe(422);
  });
});

describe('POST /api/auth/login', () => {
  it('세션 쿠키를 설정하고 /me와 같은 모양으로 응답한다', async () => {
    const t = createTestApi();
    const member = roleMembers.approved;

    const res = await t.request('anon', 'POST', '/api/auth/login', {
      body: { email: ` ${member.email.toUpperCase()} `, password: testPassword },
    });
    const body = loginResponseSchema.parse(await res.json());

    expect(res.status).toBe(200);
    expect(body).toEqual({ role: 'approved', memberId: member.id, status: 'approved', name: member.name });
    const cookie = sessionCookieOf(res);
    expect(cookie).toBeTruthy();
    const me = await t.app.request('/api/me', { headers: { cookie: `${cookieName}=${cookie}` } });
    expect(await me.json()).toEqual(body);
  });

  it('반려된 회원도 로그인하고 role pending, status rejected를 받는다', async () => {
    const t = createTestApi();
    await t.deps.members.save({ ...roleMembers.pending, status: 'rejected' });

    const res = await t.request('anon', 'POST', '/api/auth/login', {
      body: { email: roleMembers.pending.email, password: testPassword },
    });

    expect(await res.json()).toMatchObject({ role: 'pending', status: 'rejected' });
  });

  it.each([
    ['비밀번호가 틀림', roleMembers.approved.email, 'wrong-password'],
    ['가입하지 않은 이메일', 'nobody@example.test', testPassword],
  ])('%s: 같은 문구로 401이고 쿠키를 설정하지 않는다', async (_, email, password) => {
    const t = createTestApi();

    const res = await t.request('anon', 'POST', '/api/auth/login', { body: { email, password } });

    expect(res.status).toBe(401);
    expect(await errorOf(res)).toEqual({ code: 'unauthenticated', message: '이메일 또는 비밀번호가 맞지 않습니다.' });
    expect(sessionCookieOf(res)).toBeUndefined();
  });

  it('빈 입력은 칸별 문구와 함께 422', async () => {
    const t = createTestApi();

    const res = await t.request('anon', 'POST', '/api/auth/login', { body: { email: '', password: '' } });

    expect(res.status).toBe(422);
    expect((await errorOf(res)).fields).toEqual({ email: MESSAGES.email, password: MESSAGES.required });
  });

  it('Origin이 없는 로그인 요청은 403', async () => {
    const t = createTestApi();

    const res = await t.request('anon', 'POST', '/api/auth/login', {
      body: { email: roleMembers.approved.email, password: testPassword },
      origin: null,
    });

    expect(res.status).toBe(403);
  });
});

describe('POST /api/auth/logout', () => {
  it('로그인 상태면 이 세션을 끝내고 204와 함께 쿠키를 삭제한다', async () => {
    const t = createTestApi();
    const session = t.deps.auth.createSession(roleMembers.approved.id);
    const signOut = vi.spyOn(t.deps.auth, 'signOut');

    const res = await send(t, 'POST', '/api/auth/logout', cookieHeader(session));

    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(sessionCookieOf(res)).toBe('');
    expect(signOut).toHaveBeenCalledExactlyOnceWith(session);
    expect(await t.deps.auth.verifySession(session)).toBeNull();
  });

  it('같은 계정의 다른 세션(다른 기기)은 유지한다', async () => {
    const t = createTestApi();
    const phone = t.deps.auth.createSession(roleMembers.approved.id);
    const laptop = t.deps.auth.createSession(roleMembers.approved.id);

    const res = await send(t, 'POST', '/api/auth/logout', cookieHeader(phone));

    expect(res.status).toBe(204);
    expect(await t.deps.auth.verifySession(phone)).toBeNull();
    expect(await t.deps.auth.verifySession(laptop)).not.toBeNull();
    const me = await send(t, 'GET', '/api/me', cookieHeader(laptop));
    expect(await me.json()).toMatchObject({ role: 'approved', memberId: roleMembers.approved.id });
  });

  it('만료된 세션이어도 쿠키의 세션으로 signOut을 호출하고 204와 함께 쿠키를 삭제한다', async () => {
    const t = createTestApi();
    const expired = t.deps.auth.createSession(roleMembers.approved.id);
    // 인증 공급자가 만료로 판정한다(viewer는 비로그인이 된다). signOut은 계약상 만료 세션에도 성공한다.
    vi.spyOn(t.deps.auth, 'verifySession').mockResolvedValue(null);
    const signOut = vi.spyOn(t.deps.auth, 'signOut');

    const res = await send(t, 'POST', '/api/auth/logout', cookieHeader(expired));

    expect(res.status).toBe(204);
    expect(sessionCookieOf(res)).toBe('');
    expect(signOut).toHaveBeenCalledExactlyOnceWith(expired);
  });

  it('쿠키가 없는 비로그인도 204이고 인증 공급자를 호출하지 않는다', async () => {
    const t = createTestApi();
    const signOut = vi.spyOn(t.deps.auth, 'signOut');

    const res = await send(t, 'POST', '/api/auth/logout');

    expect(res.status).toBe(204);
    expect(sessionCookieOf(res)).toBe('');
    expect(signOut).not.toHaveBeenCalled();
  });

  it('형식이 깨진 쿠키는 넘길 세션이 없으므로 인증 공급자를 호출하지 않고 204', async () => {
    const t = createTestApi();
    const signOut = vi.spyOn(t.deps.auth, 'signOut');

    const res = await send(t, 'POST', '/api/auth/logout', `${cookieName}=broken!`);

    expect(res.status).toBe(204);
    expect(sessionCookieOf(res)).toBe('');
    expect(signOut).not.toHaveBeenCalled();
  });

  it('인증 공급자의 signOut이 실패하면 500으로 알리되 쿠키는 삭제한다', async () => {
    const t = createTestApi();
    vi.spyOn(t.deps.auth, 'signOut').mockRejectedValue(new Error('provider down'));

    const res = await t.request('approved', 'POST', '/api/auth/logout');

    expect(res.status).toBe(500);
    expect(sessionCookieOf(res)).toBe('');
  });

  it('Origin이 없으면 403이고 세션을 끝내지 않는다', async () => {
    const t = createTestApi();
    const signOut = vi.spyOn(t.deps.auth, 'signOut');

    const res = await t.request('approved', 'POST', '/api/auth/logout', { origin: null });

    expect(res.status).toBe(403);
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/password-reset/mail', () => {
  it('가입 여부와 무관하게 같은 204 응답이고 정규화한 이메일로 요청한다', async () => {
    const t = createTestApi();

    const known = await t.request('anon', 'POST', '/api/auth/password-reset/mail', {
      body: { email: roleMembers.approved.email.toUpperCase() },
    });
    const unknown = await t.request('anon', 'POST', '/api/auth/password-reset/mail', {
      body: { email: 'nobody@example.test' },
    });

    expect([known.status, unknown.status]).toEqual([204, 204]);
    expect(await known.text()).toBe(await unknown.text());
    expect(t.deps.auth.passwordResetRequests).toEqual([roleMembers.approved.email, 'nobody@example.test']);
  });

  it('이메일 형식이 틀리면 422', async () => {
    const t = createTestApi();

    const res = await t.request('anon', 'POST', '/api/auth/password-reset/mail', { body: { email: 'nope' } });

    expect(res.status).toBe(422);
    expect((await errorOf(res)).fields).toEqual({ email: MESSAGES.email });
  });
});

describe('POST /api/auth/password-reset', () => {
  it('메일 링크의 토큰으로 비밀번호를 바꾸고 204', async () => {
    const t = createTestApi();
    const member = roleMembers.approved;
    await t.deps.auth.requestPasswordReset(member.email);
    const token = t.deps.auth.lastResetToken(member.email)!;

    const res = await t.request('anon', 'POST', '/api/auth/password-reset', {
      body: { token, newPassword: 'brand-new-password' },
    });

    expect(res.status).toBe(204);
    expect(t.deps.auth.passwordOf(member.id)).toBe('brand-new-password');
  });

  it('틀리거나 만료된 토큰은 401', async () => {
    const t = createTestApi();

    const res = await t.request('anon', 'POST', '/api/auth/password-reset', {
      body: { token: 'reset-unknown', newPassword: 'brand-new-password' },
    });

    expect(res.status).toBe(401);
  });

  it('새 비밀번호 규칙과 빈 토큰은 422', async () => {
    const t = createTestApi();

    const res = await t.request('anon', 'POST', '/api/auth/password-reset', { body: { token: '', newPassword: 'short' } });

    expect(res.status).toBe(422);
    expect((await errorOf(res)).fields).toEqual({ token: MESSAGES.required, newPassword: MESSAGES.password });
  });
});

describe('POST /api/auth/password', () => {
  it.each(['pending', 'approved', 'admin'] as const)('%s는 현재 비밀번호를 확인한 뒤 바꾸고 현재 세션을 유지한다. 다른 기기 세션은 끝난다', async (role) => {
    const t = createTestApi();
    const member = roleMembers[role];
    const otherDevice = t.deps.auth.createSession(member.id);

    const res = await t.request(role, 'POST', '/api/auth/password', {
      body: { currentPassword: testPassword, newPassword: 'changed-password-1' },
    });

    expect(res.status).toBe(204);
    expect(t.deps.auth.passwordOf(member.id)).toBe('changed-password-1');
    const me = await t.request(role, 'GET', '/api/me');
    expect(await me.json()).toMatchObject({ memberId: member.id });
    expect(await t.deps.auth.verifySession(otherDevice)).toBeNull();
  });

  it('현재 비밀번호가 틀리면 currentPassword 칸 오류로 422이고 바꾸지 않는다', async () => {
    const t = createTestApi();

    const res = await t.request('approved', 'POST', '/api/auth/password', {
      body: { currentPassword: 'wrong-password', newPassword: 'changed-password-1' },
    });

    expect(res.status).toBe(422);
    expect((await errorOf(res)).fields).toEqual({ currentPassword: '현재 비밀번호가 맞지 않습니다.' });
    expect(t.deps.auth.passwordOf(roleMembers.approved.id)).toBe(testPassword);
  });

  it('새 비밀번호가 규칙에 맞지 않으면 422', async () => {
    const t = createTestApi();

    const res = await t.request('approved', 'POST', '/api/auth/password', {
      body: { currentPassword: testPassword, newPassword: 'short' },
    });

    expect(res.status).toBe(422);
    expect((await errorOf(res)).fields).toEqual({ newPassword: MESSAGES.password });
  });

  it('비로그인은 입력을 보기 전에 401', async () => {
    const t = createTestApi();

    const res = await t.request('anon', 'POST', '/api/auth/password', { body: {} });

    expect(res.status).toBe(401);
    expect(await errorOf(res)).toEqual({ code: 'unauthenticated', message: '로그인이 필요합니다.' });
  });
});
