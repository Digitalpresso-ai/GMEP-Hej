import { describe, expect, it } from 'vitest';
import { createSignOut } from '../../../../src/application/usecases/auth/sign-out';
import { Unauthenticated } from '../../../../src/domain/errors';
import { anonymousViewer } from '../../../../src/domain/viewer';
import { createInMemoryDependencies } from '../../../support/dependencies';

describe('로그아웃', () => {
  it('세션을 끝낸다', async () => {
    const deps = createInMemoryDependencies();
    const accountId = deps.auth.addAccount({ id: 'member-1', email: 'member1@example.test', password: 'test-password-1' });
    const session = deps.auth.createSession(accountId);
    await createSignOut(deps).execute({ role: 'pending', memberId: 'member-1' }, { session });
    expect(await deps.auth.verifySession(session)).toBeNull();
  });

  it('비로그인은 Unauthenticated', async () => {
    const deps = createInMemoryDependencies();
    await expect(createSignOut(deps).execute(anonymousViewer, { session: { token: 'x' } })).rejects.toBeInstanceOf(
      Unauthenticated,
    );
  });
});
