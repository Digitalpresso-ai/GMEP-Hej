import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { listAllMembers, toAdminCohorts, type AdminCohortOutput } from './cohort-usage';

export const listAdminCohortsAction = 'admin.listCohorts' as const;

export type ListAdminCohortsDeps = Pick<UseCaseDependencies, 'cohorts' | 'members'>;

/** 관리 화면의 기수 목록. 가입 화면과 같은 순서(sortOrder 오름차순)이고 기수별 회원 수를 함께 돌려준다. */
export function createListAdminCohorts(deps: ListAdminCohortsDeps): UseCase<void, AdminCohortOutput[]> {
  return {
    action: listAdminCohortsAction,
    async execute(viewer) {
      authorize(viewer, listAdminCohortsAction);
      const [cohorts, members] = await Promise.all([deps.cohorts.list(), listAllMembers(deps.members)]);
      return toAdminCohorts(cohorts, members);
    },
  };
}
