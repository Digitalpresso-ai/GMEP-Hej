import { describe, expect, it, vi } from 'vitest';
import { createSignIn, invalidCredentialsMessage } from '../../../../src/application/usecases/auth/sign-in';
import { Unauthenticated } from '../../../../src/domain/errors';
import { anonymousViewer } from '../../../../src/domain/viewer';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeMember } from '../../../support/fixtures';

const password = 'test-password-1';

function setup() {
  const deps = createInMemoryDependencies({
    members: [makeMember(1, { status: 'rejected' }), makeAdminMember(2)],
  });
  deps.auth.addAccount({ id: 'member-1', email: 'member1@example.test', password });
  deps.auth.addAccount({ id: 'member-2', email: 'member2@example.test', password });
  return deps;
}

describe('로그인', () => {
  it('세션과 내 상태를 돌려준다(이메일 대소문자·공백 무시)', async () => {
    const deps = setup();
    const result = await createSignIn(deps).execute(anonymousViewer, { email: ' Member2@Example.test', password });
    expect(result.me).toEqual({ role: 'admin', memberId: 'member-2', status: 'approved', name: '회원2' });
    expect(await deps.auth.verifySession(result.session)).toMatchObject({ accountId: 'member-2' });
  });

  it('반려된 회원은 role pending, status rejected', async () => {
    const result = await createSignIn(setup()).execute(anonymousViewer, { email: 'member1@example.test', password });
    expect(result.me).toEqual({ role: 'pending', memberId: 'member-1', status: 'rejected', name: '회원1' });
  });

  it('없는 이메일과 틀린 비밀번호는 같은 문구의 Unauthenticated', async () => {
    const signIn = createSignIn(setup());
    const unknown = signIn.execute(anonymousViewer, { email: 'nobody@example.test', password });
    const wrong = signIn.execute(anonymousViewer, { email: 'member1@example.test', password: 'wrong-password' });
    await expect(unknown).rejects.toBeInstanceOf(Unauthenticated);
    await expect(wrong).rejects.toBeInstanceOf(Unauthenticated);
    await expect(unknown).rejects.toThrow(invalidCredentialsMessage);
    await expect(wrong).rejects.toThrow(invalidCredentialsMessage);
  });

  it('회원 행이 없는 계정은 세션을 끝내고 같은 문구의 Unauthenticated', async () => {
    const deps = setup();
    deps.auth.addAccount({ id: 'orphan-1', email: 'orphan1@example.test', password });
    const signOut = vi.spyOn(deps.auth, 'signOut');
    await expect(
      createSignIn(deps).execute(anonymousViewer, { email: 'orphan1@example.test', password }),
    ).rejects.toThrow(invalidCredentialsMessage);
    const session = signOut.mock.calls[0]![0];
    expect(await deps.auth.verifySession(session)).toBeNull();
  });

  it('인증 공급자의 다른 오류는 그대로 발생시킨다', async () => {
    const deps = setup();
    const failure = new Error('공급자 장애');
    vi.spyOn(deps.auth, 'signIn').mockRejectedValueOnce(failure);
    await expect(createSignIn(deps).execute(anonymousViewer, { email: 'member1@example.test', password })).rejects.toBe(
      failure,
    );
  });
});
