import { normalizeEmail } from '../../../domain/member';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';

export const requestPasswordResetAction = 'auth.requestPasswordReset' as const;

export type RequestPasswordResetDeps = Pick<UseCaseDependencies, 'auth'>;

export interface RequestPasswordResetInput {
  readonly email: string;
}

/**
 * 가입 여부와 무관하게 같은 결과(값 없음)를 돌려준다. 회원 저장소를 조회하지 않아
 * 가입한 이메일과 아닌 이메일의 처리 경로가 같다. 메일 발송은 인증 공급자가 한다.
 */
export function createRequestPasswordReset(deps: RequestPasswordResetDeps): UseCase<RequestPasswordResetInput, void> {
  return {
    action: requestPasswordResetAction,
    async execute(viewer, input) {
      authorize(viewer, requestPasswordResetAction);
      await deps.auth.requestPasswordReset(normalizeEmail(input.email));
    },
  };
}
