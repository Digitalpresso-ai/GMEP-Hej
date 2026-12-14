import { Conflict, NotFound } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { listAllMembers } from './cohort-usage';

export const deleteCohortAction = 'admin.updateCohorts' as const;

export type DeleteCohortDeps = Pick<UseCaseDependencies, 'unitOfWork'>;

export interface DeleteCohortInput {
  readonly cohortId: string;
}

export const cohortInUseMessage = '이 기수로 가입한 회원이 있어 삭제할 수 없습니다.';

/**
 * 회원이 쓰지 않는 기수만 삭제한다. 승인 대기·반려 신청도 기수를 참조하므로 함께 센다.
 * 확인과 삭제 사이에 가입이 들어오면 DB 외래키가 삭제를 막고 저장소가 Conflict를 낸다.
 */
export function createDeleteCohort(deps: DeleteCohortDeps): UseCase<DeleteCohortInput, void> {
  return {
    action: deleteCohortAction,
    async execute(viewer, input) {
      authorize(viewer, deleteCohortAction);
      await deps.unitOfWork.run(async ({ cohorts, members }) => {
        const cohort = await cohorts.findById(input.cohortId);
        if (cohort === null) throw new NotFound('기수를 찾을 수 없습니다.');
        const all = await listAllMembers(members);
        if (all.some((member) => member.cohortId === cohort.id)) throw new Conflict(cohortInUseMessage);
        await cohorts.delete(cohort.id);
      });
    },
  };
}
