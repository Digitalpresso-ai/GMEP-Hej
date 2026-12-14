import { Conflict } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { duplicateCohortMessage, sameCohortLabel, type AdminCohortOutput } from './cohort-usage';

export const addCohortAction = 'admin.updateCohorts' as const;

export type AddCohortDeps = Pick<UseCaseDependencies, 'cohorts' | 'ids'>;

export interface AddCohortInput {
  readonly label: string;
}

/** 목록 맨 뒤에 추가한다. 새 기수라 쓰는 회원이 없다. */
export function createAddCohort(deps: AddCohortDeps): UseCase<AddCohortInput, AdminCohortOutput> {
  return {
    action: addCohortAction,
    async execute(viewer, input) {
      authorize(viewer, addCohortAction);
      const cohorts = await deps.cohorts.list();
      if (cohorts.some((cohort) => sameCohortLabel(cohort.label, input.label))) throw new Conflict(duplicateCohortMessage);
      const sortOrder = cohorts.reduce((max, cohort) => Math.max(max, cohort.sortOrder), 0) + 1;
      const cohort = { id: deps.ids.next(), label: input.label, sortOrder };
      await deps.cohorts.save(cohort);
      return { ...cohort, memberCount: 0, approvedCount: 0 };
    },
  };
}
