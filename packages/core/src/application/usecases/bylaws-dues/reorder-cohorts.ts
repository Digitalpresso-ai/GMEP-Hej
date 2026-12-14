import { Conflict } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { listAllMembers, toAdminCohorts, type AdminCohortOutput } from './cohort-usage';

export const reorderCohortsAction = 'admin.updateCohorts' as const;

export type ReorderCohortsDeps = Pick<UseCaseDependencies, 'unitOfWork'>;

export interface ReorderCohortsInput {
  /** 새 순서의 기수 ID 전체 */
  readonly cohortIds: readonly string[];
}

/**
 * 받은 순서대로 sortOrder를 1부터 다시 매긴다. 여러 기수를 함께 바꾸므로 한 트랜잭션에서 저장한다.
 * 목록이 지금 기수 전체와 다르면(그사이 추가·삭제됨) 저장하지 않고 Conflict를 낸다.
 */
export function createReorderCohorts(deps: ReorderCohortsDeps): UseCase<ReorderCohortsInput, AdminCohortOutput[]> {
  return {
    action: reorderCohortsAction,
    async execute(viewer, input) {
      authorize(viewer, reorderCohortsAction);
      return deps.unitOfWork.run(async ({ cohorts, members }) => {
        const current = await cohorts.list();
        const byId = new Map(current.map((cohort) => [cohort.id, cohort]));
        const requested = new Set(input.cohortIds);
        if (requested.size !== input.cohortIds.length || requested.size !== byId.size || input.cohortIds.some((id) => !byId.has(id))) {
          throw new Conflict('기수 목록이 바뀌었습니다. 새로 불러온 뒤 다시 시도해 주세요.');
        }
        const reordered = input.cohortIds.map((id, index) => ({ ...byId.get(id)!, sortOrder: index + 1 }));
        for (const cohort of reordered) {
          if (cohort.sortOrder !== byId.get(cohort.id)!.sortOrder) await cohorts.save(cohort);
        }
        return toAdminCohorts(reordered, await listAllMembers(members));
      });
    },
  };
}
