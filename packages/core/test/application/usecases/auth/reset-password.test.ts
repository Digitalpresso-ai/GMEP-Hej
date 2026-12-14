import { describe, expect, it } from 'vitest';
import { createResetPassword } from '../../../../src/application/usecases/auth/reset-password';
import { Unauthenticated } from '../../../../src/domain/errors';
import { anonymousViewer } from '../../../../src/domain/viewer';
import { createInMemoryDependencies } from '../../../support/dependencies';

describe('새 비밀번호 설정', () => {
  it('재설정 토큰으로 비밀번호를 바꾼다', async () => {
    const deps = createInMemoryDependencies();
    const id = deps.auth.addAccount({ email: 'member1@example.test', password: 'test-password-1' });
    await deps.auth.requestPasswordReset('member1@example.test');
    const token = deps.auth.lastResetToken('member1@example.test')!;

    await createResetPassword(deps).execute(anonymousViewer, { token, newPassword: 'test-password-2' });
    expect(deps.auth.passwordOf(id)).toBe('test-password-2');
  });

  it('틀리거나 이미 쓴 토큰은 Unauthenticated', async () => {
    const deps = createInMemoryDependencies();
    deps.auth.addAccount({ email: 'member1@example.test', password: 'test-password-1' });
    await deps.auth.requestPasswordReset('member1@example.test');
    const token = deps.auth.lastResetToken('member1@example.test')!;
    const reset = createResetPassword(deps);

    await expect(reset.execute(anonymousViewer, { token: 'reset-x', newPassword: 'test-password-2' })).rejects.toBeInstanceOf(
      Unauthenticated,
    );
    await reset.execute(anonymousViewer, { token, newPassword: 'test-password-2' });
    await expect(reset.execute(anonymousViewer, { token, newPassword: 'test-password-3' })).rejects.toBeInstanceOf(
      Unauthenticated,
    );
  });
});
