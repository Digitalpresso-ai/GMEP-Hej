import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';

// 신청 목록과 같은 정보 범위라서 같은 행동으로 검사한다.
export const countPendingApplicationsAction = 'admin.listApplications' as const;

export type CountPendingApplicationsDeps = Pick<UseCaseDependencies, 'members'>;

export interface CountPendingApplicationsOutput {
  /** 관리 탭 배지에 표시할 승인 대기 신청 수. 반려는 세지 않는다. */
  readonly pendingCount: number;
}

export function createCountPendingApplications(
  deps: CountPendingApplicationsDeps,
): UseCase<void, CountPendingApplicationsOutput> {
  return {
    action: countPendingApplicationsAction,
    async execute(viewer) {
      authorize(viewer, countPendingApplicationsAction);
      return { pendingCount: await deps.members.countPending() };
    },
  };
}
