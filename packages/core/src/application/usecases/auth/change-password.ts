import { NotFound, Validation, isDomainError } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { AuthSession } from '../../ports/auth-gateway';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';

export const changePasswordAction = 'auth.changePassword' as const;

export type ChangePasswordDeps = Pick<UseCaseDependencies, 'members' | 'auth'>;

export interface ChangePasswordInput {
  readonly currentPassword: string;
  readonly newPassword: string;
  /** 요청을 보낸 viewer의 세션. 비밀번호를 바꾼 뒤에도 이 세션은 유지된다. */
  readonly session: AuthSession;
}

export function createChangePassword(deps: ChangePasswordDeps): UseCase<ChangePasswordInput, void> {
  return {
    action: changePasswordAction,
    async execute(viewer, input) {
      authorize(viewer, changePasswordAction);
      const memberId = viewerMemberId(viewer);
      const member = await deps.members.findById(memberId);
      if (member === null) throw new NotFound('회원 정보를 찾을 수 없습니다.');

      let check;
      try {
        check = await deps.auth.signIn({ email: member.email, password: input.currentPassword });
      } catch (error) {
        // Unauthenticated를 그대로 내보내면 API가 401로 바꿔 web이 로그인 화면으로 이동한다. 입력 오류로 알린다.
        if (isDomainError(error) && error.code === 'unauthenticated') {
          throw new Validation(undefined, [{ path: 'currentPassword', message: '현재 비밀번호가 맞지 않습니다.' }]);
        }
        throw error;
      }
      // 확인용으로 만든 세션은 끝낸다. 사용자가 쓰고 있는 세션은 changePassword가 유지하고 다른 기기의 세션은 끝낸다.
      await deps.auth.signOut(check.session);
      await deps.auth.changePassword(input.session, input.newPassword);
    },
  };
}
