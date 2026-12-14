import { describe, expect, it, vi } from 'vitest';
import { createSignUp, type SignUpInput } from '../../../../src/application/usecases/auth/sign-up';
import { Conflict, Validation } from '../../../../src/domain/errors';
import { anonymousViewer } from '../../../../src/domain/viewer';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { fixtureDate, makeMember } from '../../../support/fixtures';

const input: SignUpInput = {
  name: '가입자1',
  cohortId: 'cohort-2',
  email: '  Signup1@Example.TEST ',
  password: 'test-password-1',
  consent: true,
  company: '테스트회사',
  phone: '010-0000-1111',
};

describe('가입', () => {
  it('승인 대기 회원을 저장하고 로그인한 세션을 돌려준다', async () => {
    const deps = createInMemoryDependencies();
    const result = await createSignUp(deps).execute(anonymousViewer, input);

    expect(result.status).toBe('pending');
    expect(deps.auth.hasAccount(result.memberId)).toBe(true);
    expect(await deps.auth.verifySession(result.session)).toMatchObject({ accountId: result.memberId });

    const saved = await deps.members.findById(result.memberId);
    expect(saved).toEqual({
      id: result.memberId,
      name: '가입자1',
      cohortId: 'cohort-2',
      email: 'signup1@example.test',
      company: '테스트회사',
      phone: '010-0000-1111',
      photoPath: null,
      status: 'pending',
      isAdmin: false,
      consentAt: fixtureDate,
      createdAt: fixtureDate,
      approvedAt: null,
      approvedBy: null,
    });
  });

  it('입력에 섞인 상태·관리자 값은 저장하지 않는다', async () => {
    const deps = createInMemoryDependencies();
    const forged = { ...input, status: 'approved', isAdmin: true, photoPath: 'members/other/x.png' };
    const result = await createSignUp(deps).execute(anonymousViewer, forged as SignUpInput);
    expect(await deps.members.findById(result.memberId)).toMatchObject({
      status: 'pending',
      isAdmin: false,
      photoPath: null,
    });
  });

  it('동의하지 않으면 Validation이고 계정을 만들지 않는다', async () => {
    const deps = createInMemoryDependencies();
    const signUp = vi.spyOn(deps.auth, 'signUp');
    await expect(createSignUp(deps).execute(anonymousViewer, { ...input, consent: false })).rejects.toMatchObject({
      code: 'validation',
      issues: [{ path: 'consent' }],
    });
    expect(signUp).not.toHaveBeenCalled();
  });

  it('없는 기수면 Validation이고 계정을 만들지 않는다', async () => {
    const deps = createInMemoryDependencies();
    const signUp = vi.spyOn(deps.auth, 'signUp');
    const run = createSignUp(deps).execute(anonymousViewer, { ...input, cohortId: 'cohort-x' });
    await expect(run).rejects.toBeInstanceOf(Validation);
    await expect(run).rejects.toMatchObject({ issues: [{ path: 'cohortId' }] });
    expect(signUp).not.toHaveBeenCalled();
  });

  it('회원으로 가입한 이메일이면 Conflict이고 계정을 만들지 않는다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1, { email: 'signup1@example.test' })] });
    const signUp = vi.spyOn(deps.auth, 'signUp');
    await expect(createSignUp(deps).execute(anonymousViewer, input)).rejects.toBeInstanceOf(Conflict);
    expect(signUp).not.toHaveBeenCalled();
  });

  it('인증 계정만 있는 이메일이면 인증 공급자의 Conflict를 그대로 발생시킨다', async () => {
    const deps = createInMemoryDependencies();
    deps.auth.addAccount({ email: 'signup1@example.test', password: 'test-password-9' });
    await expect(createSignUp(deps).execute(anonymousViewer, input)).rejects.toBeInstanceOf(Conflict);
    expect(deps.members.all()).toEqual([]);
  });

  it('회원 저장이 실패하면 방금 만든 인증 계정을 삭제하고 같은 오류를 발생시킨다', async () => {
    const deps = createInMemoryDependencies();
    const failure = new Error('저장 실패');
    vi.spyOn(deps.members, 'save').mockRejectedValueOnce(failure);
    const signUp = vi.spyOn(deps.auth, 'signUp');
    const deleteAccount = vi.spyOn(deps.auth, 'deleteAccount');
    const signIn = vi.spyOn(deps.auth, 'signIn');

    await expect(createSignUp(deps).execute(anonymousViewer, input)).rejects.toBe(failure);

    const { accountId } = await signUp.mock.results[0]!.value;
    expect(deleteAccount).toHaveBeenCalledWith(accountId);
    expect(deps.auth.hasAccount(accountId)).toBe(false);
    expect(signIn).not.toHaveBeenCalled();
  });

  it('계정 삭제까지 실패해도 원래 저장 오류를 발생시킨다', async () => {
    const deps = createInMemoryDependencies();
    const failure = new Conflict('이미 가입한 이메일입니다.');
    vi.spyOn(deps.members, 'save').mockRejectedValueOnce(failure);
    vi.spyOn(deps.auth, 'deleteAccount').mockRejectedValueOnce(new Error('삭제 실패'));
    await expect(createSignUp(deps).execute(anonymousViewer, input)).rejects.toBe(failure);
  });
});
