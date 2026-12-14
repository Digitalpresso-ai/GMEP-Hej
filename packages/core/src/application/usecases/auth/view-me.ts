import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { toMeOutput, type MeOutput } from './me-output';

export const viewMeAction = 'auth.viewMe' as const;

export type ViewMeDeps = Pick<UseCaseDependencies, 'members'>;

export type ViewMeOutput = MeOutput;

/** 비로그인은 { role: 'anon' }. 반려된 회원은 role 'pending', status 'rejected'. */
export function createViewMe(deps: ViewMeDeps): UseCase<void, ViewMeOutput> {
  return {
    action: viewMeAction,
    async execute(viewer) {
      authorize(viewer, viewMeAction);
      if (viewer.memberId === null) return toMeOutput(null);
      return toMeOutput(await deps.members.findById(viewer.memberId));
    },
  };
}
