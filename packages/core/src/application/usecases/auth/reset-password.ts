import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';

export const resetPasswordAction = 'auth.resetPassword' as const;

export type ResetPasswordDeps = Pick<UseCaseDependencies, 'auth'>;

export interface ResetPasswordInput {
  /** 재설정 메일 링크의 토큰 */
  readonly token: string;
  readonly newPassword: string;
}

/** 토큰이 틀리거나 만료되면 AuthGateway가 Unauthenticated를 발생시킨다. */
export function createResetPassword(deps: ResetPasswordDeps): UseCase<ResetPasswordInput, void> {
  return {
    action: resetPasswordAction,
    async execute(viewer, input) {
      authorize(viewer, resetPasswordAction);
      await deps.auth.resetPassword({ token: input.token, newPassword: input.newPassword });
    },
  };
}
