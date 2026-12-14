import {
  Conflict,
  duplicateEmailMessage,
  isDomainError,
  Unauthenticated,
  Validation,
  type AuthSession,
} from '@gmep-hej/core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  invalidResetTokenMessage,
  isExpiring,
  SupabaseAuthGateway,
  weakPasswordMessage,
} from '../../src/supabase';
import { FakeSupabase } from './support/fake-supabase';

const appOrigin = 'https://app.example.test';
const email = 'member1@example.test';
const password = 'test-password-1';

let fake: FakeSupabase;
let gateway: SupabaseAuthGateway;

beforeEach(() => {
  fake = new FakeSupabase();
  gateway = new SupabaseAuthGateway({
    url: fake.url,
    publishableKey: fake.publishableKey,
    secretKey: fake.secretKey,
    appOrigin,
    fetch: fake.fetch,
  });
});

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => {
      throw new Error('성공하면 안 됩니다.');
    },
    (error: unknown) => error,
  );
}

describe('signUp', () => {
  it('관리자 API로 이메일 인증된 계정을 만들고 계정 ID만 돌려준다(세션은 만들지 않는다)', async () => {
    const { accountId } = await gateway.signUp({ email, password });

    expect(fake.user(accountId)).toMatchObject({ email, emailConfirmed: true });
    const [request] = fake.requestsTo('POST', '/auth/v1/admin/users');
    expect(request).toMatchObject({ apikey: fake.secretKey, body: { email, password, email_confirm: true } });
    expect(fake.requestsTo('POST', '/auth/v1/token')).toEqual([]);
  });

  it('이미 가입한 이메일이면 Conflict', async () => {
    fake.addUser(email, password);

    expect(await rejection(gateway.signUp({ email, password }))).toEqual(new Conflict(duplicateEmailMessage));
  });

  it('공급자가 비밀번호를 거부하면 password 칸의 Validation', async () => {
    const error = await rejection(gateway.signUp({ email, password: '123' }));

    expect(error).toBeInstanceOf(Validation);
    expect((error as Validation).issues).toEqual([{ path: 'password', message: weakPasswordMessage }]);
  });

  it('공급자에 닿지 못하면 도메인 오류가 아닌 오류를 그대로 발생시킨다', async () => {
    fake.unavailable = true;

    const error = await rejection(gateway.signUp({ email, password }));
    expect(error).toBeInstanceOf(Error);
    expect(isDomainError(error)).toBe(false);
  });
});

describe('signIn', () => {
  it('publishable key로 로그인하고 access_token과 refresh_token만 담은 세션을 돌려준다', async () => {
    const accountId = fake.addUser(email, password);

    const signedIn = await gateway.signIn({ email, password });

    expect(signedIn.accountId).toBe(accountId);
    expect(Object.keys(signedIn.session).sort()).toEqual(['access_token', 'refresh_token']);
    expect(fake.isSessionActive(signedIn.session.access_token!)).toBe(true);
    expect(fake.requestsTo('POST', '/auth/v1/token')[0]?.apikey).toBe(fake.publishableKey);
  });

  it('비밀번호가 틀리거나 없는 이메일이면 같은 Unauthenticated', async () => {
    fake.addUser(email, password);

    const wrongPassword = await rejection(gateway.signIn({ email, password: 'wrong-password' }));
    const unknownEmail = await rejection(gateway.signIn({ email: 'nobody@example.test', password }));

    expect(wrongPassword).toBeInstanceOf(Unauthenticated);
    expect(unknownEmail).toEqual(wrongPassword);
  });

  it('공급자에 닿지 못하면 Unauthenticated가 아닌 오류를 발생시킨다', async () => {
    fake.addUser(email, password);
    fake.unavailable = true;

    expect(isDomainError(await rejection(gateway.signIn({ email, password })))).toBe(false);
  });
});

describe('verifySession', () => {
  it('유효한 세션이면 계정 ID와 받은 세션 객체를 그대로 돌려준다', async () => {
    const accountId = fake.addUser(email, password);
    const session = fake.issueSession(accountId);

    const verified = await gateway.verifySession(session);

    expect(verified).toEqual({ accountId, session });
    expect(verified?.session).toBe(session);
    expect(fake.requestsTo('GET', '/auth/v1/user')[0]?.bearer).toBe(session.access_token);
  });

  it('access token이 만료됐으면 확인 없이 갱신하고 갱신한 세션을 돌려준다', async () => {
    const accountId = fake.addUser(email, password);
    const expired = fake.issueSession(accountId, -60);

    const verified = await gateway.verifySession(expired);

    expect(verified?.accountId).toBe(accountId);
    expect(verified?.session).not.toEqual(expired);
    expect(Object.keys(verified!.session).sort()).toEqual(['access_token', 'refresh_token']);
    expect(fake.requestsTo('GET', '/auth/v1/user')).toEqual([]);
    // 갱신한 세션은 바로 쓸 수 있고, 이전 refresh token은 다시 쓸 수 없다.
    expect(await gateway.verifySession(verified!.session)).toMatchObject({ accountId });
    expect(await gateway.verifySession({ access_token: 'x', refresh_token: expired.refresh_token })).toBeNull();
  });

  it('토큰 안의 만료 시각은 남았지만 서버가 거부하면 갱신한다', async () => {
    const accountId = fake.addUser(email, password);
    const session = fake.issueSession(accountId);
    fake.expireOnServer(session.access_token);

    const verified = await gateway.verifySession(session);

    expect(verified?.accountId).toBe(accountId);
    expect(verified?.session.access_token).not.toBe(session.access_token);
  });

  it('로그아웃한 세션이나 탈퇴한 계정의 세션은 null', async () => {
    const accountId = fake.addUser(email, password);
    const loggedOut = fake.issueSession(accountId);
    await gateway.signOut(loggedOut);
    expect(await gateway.verifySession(loggedOut)).toBeNull();

    const other = fake.issueSession(accountId);
    await gateway.deleteAccount(accountId);
    expect(await gateway.verifySession(other)).toBeNull();
  });

  it('형식이 맞지 않는 세션은 요청 없이 null', async () => {
    expect(await gateway.verifySession({ token: 'abc' })).toBeNull();
    expect(await gateway.verifySession({ access_token: 'abc' })).toBeNull();
    expect(fake.requests).toEqual([]);
  });

  it('공급자에 닿지 못하면 null이 아니라 오류를 발생시킨다(로그인한 사용자가 쿠키를 잃지 않게)', async () => {
    const accountId = fake.addUser(email, password);
    const session = fake.issueSession(accountId);
    fake.unavailable = true;

    await expect(gateway.verifySession(session)).rejects.toBeInstanceOf(Error);
  });

  it('여러 사용자의 세션을 동시에 갱신해도 각자 자기 세션을 받는다', async () => {
    const ids = [1, 2, 3].map((n) => fake.addUser(`member${n}@example.test`, password));
    const sessions = ids.map((id) => fake.issueSession(id, -60));

    const results = await Promise.all(sessions.map((session) => gateway.verifySession(session)));

    expect(results.map((result) => result?.accountId)).toEqual(ids);
    const tokens = results.map((result) => result?.session.access_token);
    expect(new Set(tokens).size).toBe(3);
  });
});

describe('signOut', () => {
  it('이 세션만 끝낸다(scope=local). 같은 계정의 다른 세션은 유지한다', async () => {
    fake.addUser(email, password);
    const thisDevice = (await gateway.signIn({ email, password })).session;
    const otherDevice = (await gateway.signIn({ email, password })).session;

    await gateway.signOut(thisDevice);

    expect(fake.isSessionActive(thisDevice.access_token!)).toBe(false);
    expect(fake.isSessionActive(otherDevice.access_token!)).toBe(true);
    const logouts = fake.requestsTo('POST', '/auth/v1/logout');
    expect(logouts.map((request) => request.query.get('scope'))).toEqual(['local']);
    expect(logouts[0]?.apikey).toBe(fake.publishableKey);
  });

  it('access token이 만료됐으면 갱신한 세션을 끝낸다', async () => {
    const accountId = fake.addUser(email, password);
    const expired = fake.issueSession(accountId, -60);

    await gateway.signOut(expired);

    const [logout] = fake.requestsTo('POST', '/auth/v1/logout');
    expect(logout?.bearer).not.toBe(expired.access_token);
    expect(fake.isSessionActive(logout!.bearer!)).toBe(false);
    expect(fake.requestsTo('POST', '/auth/v1/token').map((request) => request.query.get('grant_type'))).toEqual([
      'refresh_token',
    ]);
  });

  it('서버가 access token을 거부하면 갱신한 뒤 끝낸다', async () => {
    const accountId = fake.addUser(email, password);
    const session = fake.issueSession(accountId);
    fake.expireOnServer(session.access_token);

    await gateway.signOut(session);

    const logouts = fake.requestsTo('POST', '/auth/v1/logout');
    expect(logouts).toHaveLength(2);
    expect(fake.isSessionActive(logouts[1]!.bearer!)).toBe(false);
  });

  it('이미 끝난 세션이나 갱신도 거부되는 세션이어도 성공한다', async () => {
    const accountId = fake.addUser(email, password);
    const session = fake.issueSession(accountId);
    await gateway.signOut(session);

    await expect(gateway.signOut(session)).resolves.toBeUndefined();
    await expect(gateway.signOut({ access_token: 'not-a-jwt', refresh_token: 'unknown' })).resolves.toBeUndefined();
    await expect(gateway.signOut({})).resolves.toBeUndefined();
  });
});

describe('requestPasswordReset', () => {
  it('재설정 링크가 서비스의 /reset-password로 돌아오게 요청한다', async () => {
    fake.addUser(email, password);

    await gateway.requestPasswordReset(email);

    const [request] = fake.requestsTo('POST', '/auth/v1/recover');
    expect(request?.query.get('redirect_to')).toBe(`${appOrigin}/reset-password`);
    expect(request?.apikey).toBe(fake.publishableKey);
    expect(fake.lastRecoveryToken(email)).toBeDefined();
  });

  it('가입하지 않은 이메일이어도, 가입한 이메일에만 걸리는 발송 간격 제한(429)에도 같은 결과(성공)', async () => {
    fake.addUser(email, password);
    fake.rateLimitRecovery = true;

    await expect(gateway.requestPasswordReset('nobody@example.test')).resolves.toBeUndefined();
    await expect(gateway.requestPasswordReset(email)).resolves.toBeUndefined();
  });

  it('공급자에 닿지 못하면 오류를 발생시킨다', async () => {
    fake.unavailable = true;

    await expect(gateway.requestPasswordReset(email)).rejects.toBeInstanceOf(Error);
  });
});

describe('resetPassword', () => {
  it('메일 링크의 token_hash로 비밀번호를 바꾸고 복구 세션을 끝낸다', async () => {
    const accountId = fake.addUser(email, password);
    await gateway.requestPasswordReset(email);
    const token = fake.lastRecoveryToken(email)!;

    await gateway.resetPassword({ token, newPassword: 'new-password-2' });

    expect(fake.passwordOf(accountId)).toBe('new-password-2');
    expect(fake.requestsTo('POST', '/auth/v1/verify')[0]?.body).toMatchObject({ type: 'recovery', token_hash: token });
    const [logout] = fake.requestsTo('POST', '/auth/v1/logout');
    expect(logout?.query.get('scope')).toBe('local');
    expect(fake.isSessionActive(logout!.bearer!)).toBe(false);
    await expect(gateway.signIn({ email, password: 'new-password-2' })).resolves.toMatchObject({ accountId });
  });

  it('틀리거나 이미 쓴 토큰이면 Unauthenticated', async () => {
    fake.addUser(email, password);
    await gateway.requestPasswordReset(email);
    const token = fake.lastRecoveryToken(email)!;
    await gateway.resetPassword({ token, newPassword: 'new-password-2' });

    expect(await rejection(gateway.resetPassword({ token, newPassword: 'new-password-3' }))).toEqual(
      new Unauthenticated(invalidResetTokenMessage),
    );
    expect(await rejection(gateway.resetPassword({ token: 'wrong', newPassword: 'new-password-3' }))).toBeInstanceOf(
      Unauthenticated,
    );
    expect(await rejection(gateway.resetPassword({ token: '', newPassword: 'new-password-3' }))).toBeInstanceOf(
      Unauthenticated,
    );
  });

  it('새 비밀번호가 거부되면 newPassword 칸의 Validation이고 복구 세션은 끝낸다', async () => {
    const accountId = fake.addUser(email, password);
    await gateway.requestPasswordReset(email);

    const error = await rejection(gateway.resetPassword({ token: fake.lastRecoveryToken(email)!, newPassword: '1' }));

    expect((error as Validation).issues).toEqual([{ path: 'newPassword', message: weakPasswordMessage }]);
    expect(fake.passwordOf(accountId)).toBe(password);
    const [logout] = fake.requestsTo('POST', '/auth/v1/logout');
    expect(fake.isSessionActive(logout!.bearer!)).toBe(false);
  });
});

describe('changePassword', () => {
  it('요청한 사용자 세션으로 비밀번호를 바꾼다. 이 세션은 유지되고 같은 계정의 다른 세션은 끝난다', async () => {
    const accountId = fake.addUser(email, password);
    const session = fake.issueSession(accountId);
    const otherDevice = fake.issueSession(accountId);

    await gateway.changePassword(session, 'new-password-2');

    expect(fake.passwordOf(accountId)).toBe('new-password-2');
    const [request] = fake.requestsTo('PUT', '/auth/v1/user');
    expect(request).toMatchObject({ apikey: fake.publishableKey, bearer: session.access_token });
    expect(fake.requestsTo('PUT', `/auth/v1/admin/users/${accountId}`)).toEqual([]);
    expect(fake.isSessionActive(session.access_token)).toBe(true);
    expect(fake.isSessionActive(otherDevice.access_token)).toBe(false);
    // 갱신하지 않았으므로 쿠키에 있는 refresh token을 그대로 쓸 수 있다.
    expect(fake.requestsTo('POST', '/auth/v1/token')).toEqual([]);
    await expect(gateway.verifySession(session)).resolves.toMatchObject({ accountId, session });
  });

  it('공급자가 비밀번호를 거부하면 newPassword 칸의 Validation이고 세션은 유지된다', async () => {
    const accountId = fake.addUser(email, password);
    const session = fake.issueSession(accountId);

    expect(((await rejection(gateway.changePassword(session, '1'))) as Validation).issues).toEqual([
      { path: 'newPassword', message: weakPasswordMessage },
    ]);
    expect(((await rejection(gateway.changePassword(session, password))) as Validation).issues[0]?.path).toBe('newPassword');
    expect(fake.passwordOf(accountId)).toBe(password);
    expect(fake.isSessionActive(session.access_token)).toBe(true);
  });

  it('끝났거나 형식이 틀린 세션이면 Unauthenticated이고 바꾸지 않는다', async () => {
    const accountId = fake.addUser(email, password);
    const session = fake.issueSession(accountId);
    await gateway.signOut(session);

    expect(await rejection(gateway.changePassword(session, 'new-password-2'))).toBeInstanceOf(Unauthenticated);
    expect(await rejection(gateway.changePassword({}, 'new-password-2'))).toBeInstanceOf(Unauthenticated);
    expect(fake.passwordOf(accountId)).toBe(password);
  });

  it('공급자에 닿지 못하면 오류를 발생시킨다', async () => {
    const accountId = fake.addUser(email, password);
    const session = fake.issueSession(accountId);
    fake.unavailable = true;

    const error = await rejection(gateway.changePassword(session, 'new-password-2'));
    expect(error).toBeInstanceOf(Error);
    expect(isDomainError(error)).toBe(false);
  });
});


describe('deleteAccount', () => {
  it('계정을 삭제하고, 이미 없는 계정이어도 성공한다', async () => {
    const accountId = fake.addUser(email, password);

    await gateway.deleteAccount(accountId);
    await gateway.deleteAccount(accountId);

    expect(fake.user(accountId)).toBeUndefined();
    expect(fake.requestsTo('DELETE', `/auth/v1/admin/users/${accountId}`)).toHaveLength(1);
    expect(fake.requestsTo('DELETE', `/auth/v1/admin/users/${accountId}`)[0]?.apikey).toBe(fake.secretKey);
  });

  it('UUID가 아닌 계정 ID는 있을 수 없는 계정이므로 요청 없이 성공한다', async () => {
    await gateway.deleteAccount('member-1');

    expect(fake.requests).toEqual([]);
  });

  it('공급자에 닿지 못하면 오류를 발생시킨다', async () => {
    fake.unavailable = true;

    await expect(gateway.deleteAccount('00000000-0000-4000-8000-000000000001')).rejects.toBeInstanceOf(Error);
  });
});

describe('isExpiring', () => {
  const token = (claims: unknown) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
  const now = Date.UTC(2026, 0, 1);

  it('exp가 지났거나 30초 안에 지나면 true', () => {
    expect(isExpiring(token({ exp: now / 1000 - 1 }), now)).toBe(true);
    expect(isExpiring(token({ exp: now / 1000 + 10 }), now)).toBe(true);
    expect(isExpiring(token({ exp: now / 1000 + 3600 }), now)).toBe(false);
  });

  it('exp를 읽을 수 없으면 서버에 확인하도록 false', () => {
    for (const value of ['abc', 'a.b.c', token({}), token({ exp: 'soon' })]) expect(isExpiring(value, now)).toBe(false);
  });
});

// 쿠키에 저장되는 값의 모양을 고정한다(API의 session-cookie가 문자열 레코드로 다룬다).
it('세션은 문자열 값의 레코드다', async () => {
  fake.addUser(email, password);
  const session: AuthSession = (await gateway.signIn({ email, password })).session;
  expect(Object.values(session).every((value) => typeof value === 'string')).toBe(true);
});
