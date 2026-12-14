import { describe, expect, it, vi } from 'vitest';
import { createChangePassword } from '../../../../src/application/usecases/auth/change-password';
import { NotFound, Validation } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeMember } from '../../../support/fixtures';

const viewer = { role: 'pending', memberId: 'member-1' } as const;

function setup() {
  const deps = createInMemoryDependencies({ members: [makeMember(1)] });
  deps.auth.addAccount({ id: 'member-1', email: 'member1@example.test', password: 'test-password-1' });
  const current = deps.auth.createSession('member-1');
  return { deps, current };
}

describe('비밀번호 변경', () => {
  it('현재 비밀번호를 확인하고 바꾼다. 확인용 세션만 끝내고 현재 세션은 유지한다', async () => {
    const { deps, current } = setup();
    const signOut = vi.spyOn(deps.auth, 'signOut');
    await createChangePassword(deps).execute(viewer, {
      currentPassword: 'test-password-1',
      newPassword: 'test-password-2',
    });
    expect(deps.auth.passwordOf('member-1')).toBe('test-password-2');
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(signOut.mock.calls[0]![0]).not.toEqual(current);
    expect(await deps.auth.verifySession(current)).not.toBeNull();
  });

  it('현재 비밀번호가 틀리면 currentPassword 입력 오류이고 바꾸지 않는다', async () => {
    const { deps } = setup();
    const run = createChangePassword(deps).execute(viewer, {
      currentPassword: 'wrong-password',
      newPassword: 'test-password-2',
    });
    await expect(run).rejects.toBeInstanceOf(Validation);
    await expect(run).rejects.toMatchObject({ issues: [{ path: 'currentPassword' }] });
    expect(deps.auth.passwordOf('member-1')).toBe('test-password-1');
  });

  it('회원 행이 없으면 NotFound', async () => {
    const { deps } = setup();
    await expect(
      createChangePassword(deps).execute(
        { role: 'pending', memberId: 'member-x' },
        { currentPassword: 'test-password-1', newPassword: 'test-password-2' },
      ),
    ).rejects.toBeInstanceOf(NotFound);
  });

  it('인증 공급자가 새 비밀번호를 거부하면 그 오류를 그대로 발생시킨다', async () => {
    const { deps } = setup();
    const rejected = new Validation('비밀번호가 너무 쉽습니다.');
    vi.spyOn(deps.auth, 'changePassword').mockRejectedValueOnce(rejected);
    await expect(
      createChangePassword(deps).execute(viewer, { currentPassword: 'test-password-1', newPassword: 'aaaaaaaa' }),
    ).rejects.toBe(rejected);
  });
});
