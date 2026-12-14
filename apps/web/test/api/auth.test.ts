import { afterEach, describe, expect, it, vi } from 'vitest';
import { changePassword, login, requestPasswordResetMail, resetPassword, signup, withdraw } from '../../src/api/auth';
import { ApiError } from '../../src/api/client';
import { json, noContent, stubFetch } from '../fetch-mock';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('auth API', () => {
  it('signup은 POST /api/auth/signup으로 본문을 보내고 응답을 parse한다', async () => {
    const { calls } = stubFetch(() => json(201, { memberId: 'm1', status: 'pending' }));
    const body = { name: '홍길동', cohortId: 'c1', email: 'hong@example.test', password: 'password1', consent: true as const };
    await expect(signup(body)).resolves.toEqual({ memberId: 'm1', status: 'pending' });
    expect(calls()[0]).toMatchObject({ url: '/api/auth/signup', method: 'POST', body });
  });

  it('signup이 409면 conflict 오류를 던진다', async () => {
    stubFetch(() => json(409, { code: 'conflict', message: '이미 가입한 이메일입니다.' }));
    const error = await signup({ name: '홍길동', cohortId: 'c1', email: 'a@example.test', password: 'password1', consent: true }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('conflict');
  });

  it('login은 POST /api/auth/login으로 보내고 /me 모양의 응답을 돌려준다', async () => {
    const { calls } = stubFetch(() => json(200, { role: 'approved', memberId: 'm1', status: 'approved', name: '홍길동' }));
    await expect(login({ email: 'hong@example.test', password: 'secret' })).resolves.toMatchObject({ role: 'approved' });
    expect(calls()[0]).toMatchObject({ url: '/api/auth/login', method: 'POST', body: { email: 'hong@example.test', password: 'secret' } });
  });

  it('비밀번호 재설정 메일·재설정·변경 요청 경로와 본문', async () => {
    const { calls } = stubFetch(() => noContent());
    await requestPasswordResetMail({ email: 'hong@example.test' });
    await resetPassword({ token: 'tok', newPassword: 'newpassword' });
    await changePassword({ currentPassword: 'oldpassword', newPassword: 'newpassword' });
    expect(calls().map(({ url, method, body }) => ({ url, method, body }))).toEqual([
      { url: '/api/auth/password-reset/mail', method: 'POST', body: { email: 'hong@example.test' } },
      { url: '/api/auth/password-reset', method: 'POST', body: { token: 'tok', newPassword: 'newpassword' } },
      { url: '/api/auth/password', method: 'POST', body: { currentPassword: 'oldpassword', newPassword: 'newpassword' } },
    ]);
  });

  it('withdraw는 POST /api/me/withdraw로 현재 비밀번호를 보낸다', async () => {
    const { calls } = stubFetch(() => noContent());
    await withdraw({ currentPassword: 'oldpassword' });
    expect(calls()[0]).toMatchObject({ url: '/api/me/withdraw', method: 'POST', body: { currentPassword: 'oldpassword' } });
  });
});
