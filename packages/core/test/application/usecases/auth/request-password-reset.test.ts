import { describe, expect, it } from 'vitest';
import { createRequestPasswordReset } from '../../../../src/application/usecases/auth/request-password-reset';
import { anonymousViewer } from '../../../../src/domain/viewer';
import { recordCalls } from '../../../support/call-recorder';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeMember } from '../../../support/fixtures';

function setup() {
  const source = createInMemoryDependencies({ members: [makeMember(1)] });
  source.auth.addAccount({ id: 'member-1', email: 'member1@example.test', password: 'test-password-1' });
  return { source, ...recordCalls(source) };
}

describe('비밀번호 재설정 메일 요청', () => {
  it('정규화한 이메일로 인증 공급자에 요청하고 재설정 토큰이 발급된다', async () => {
    const { source, deps } = setup();
    await createRequestPasswordReset(deps).execute(anonymousViewer, { email: ' Member1@Example.test ' });
    expect(source.auth.passwordResetRequests).toEqual(['member1@example.test']);
    expect(source.auth.lastResetToken('member1@example.test')).toBeDefined();
  });

  it('가입한 이메일과 가입하지 않은 이메일의 결과와 호출 순서가 같다', async () => {
    const registered = setup();
    const unknown = setup();
    const a = await createRequestPasswordReset(registered.deps).execute(anonymousViewer, {
      email: 'member1@example.test',
    });
    const b = await createRequestPasswordReset(unknown.deps).execute(anonymousViewer, {
      email: 'nobody@example.test',
    });
    expect(a).toEqual(b);
    expect(registered.calls).toEqual(unknown.calls);
    expect(registered.calls).toEqual(['auth.requestPasswordReset']);
  });
});
