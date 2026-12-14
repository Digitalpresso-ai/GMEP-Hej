import { authorize } from '../../../domain/policy';
import type { AuthSession } from '../../ports/auth-gateway';
import type { UseCase, UseCaseDependencies } from '../types';

export const signOutAction = 'auth.signOut' as const;

export type SignOutDeps = Pick<UseCaseDependencies, 'auth'>;

export interface SignOutInput {
  /** 쿠키에서 꺼낸 현재 세션 */
  readonly session: AuthSession;
}

export function createSignOut(deps: SignOutDeps): UseCase<SignOutInput, void> {
  return {
    action: signOutAction,
    async execute(viewer, input) {
      authorize(viewer, signOutAction);
      await deps.auth.signOut(input.session);
    },
  };
}
