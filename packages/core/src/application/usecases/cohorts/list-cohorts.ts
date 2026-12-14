import type { Cohort } from '../../../domain/cohort';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';

export const listCohortsAction = 'cohort.list' as const;

export type ListCohortsDeps = Pick<UseCaseDependencies, 'cohorts'>;

/** 가입 화면의 기수 선택지. sortOrder 오름차순. */
export type ListCohortsOutput = Cohort[];

export function createListCohorts(deps: ListCohortsDeps): UseCase<void, ListCohortsOutput> {
  return {
    action: listCohortsAction,
    async execute(viewer) {
      authorize(viewer, listCohortsAction);
      const cohorts = await deps.cohorts.list();
      return cohorts.map(({ id, label, sortOrder }) => ({ id, label, sortOrder }));
    },
  };
}
