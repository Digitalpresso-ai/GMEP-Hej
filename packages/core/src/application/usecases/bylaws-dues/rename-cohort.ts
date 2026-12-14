import { Conflict, NotFound } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { duplicateCohortMessage, listAllMembers, sameCohortLabel, toAdminCohorts, type AdminCohortOutput } from './cohort-usage';

export const renameCohortAction = 'admin.updateCohorts' as const;

export type RenameCohortDeps = Pick<UseCaseDependencies, 'cohorts' | 'members'>;

export interface RenameCohortInput {
  readonly cohortId: string;
  readonly label: string;
}

/** 이름만 바꾼다. 회원은 기수 ID를 참조하므로 회원 정보는 그대로 두어도 새 이름으로 보인다. */
export function createRenameCohort(deps: RenameCohortDeps): UseCase<RenameCohortInput, AdminCohortOutput> {
  return {
    action: renameCohortAction,
    async execute(viewer, input) {
      authorize(viewer, renameCohortAction);
      const cohorts = await deps.cohorts.list();
      const target = cohorts.find((cohort) => cohort.id === input.cohortId);
      if (target === undefined) throw new NotFound('기수를 찾을 수 없습니다.');
      if (cohorts.some((cohort) => cohort.id !== target.id && sameCohortLabel(cohort.label, input.label))) {
        throw new Conflict(duplicateCohortMessage);
      }
      const renamed = { ...target, label: input.label };
      await deps.cohorts.save(renamed);
      const [output] = toAdminCohorts([renamed], await listAllMembers(deps.members));
      return output!;
    },
  };
}
