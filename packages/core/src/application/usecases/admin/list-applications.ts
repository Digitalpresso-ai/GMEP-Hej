import type { Member } from '../../../domain/member';
import { authorize } from '../../../domain/policy';
import { cohortLabelOf, loadCohortLabels } from '../members/member-output';
import type { UseCase, UseCaseDependencies } from '../types';

export const listApplicationsAction = 'admin.listApplications' as const;

export type ListApplicationsDeps = Pick<UseCaseDependencies, 'members' | 'cohorts'>;

/** 관리자가 가입 이메일로 본인 여부를 확인한다. 연락처(전화·링크)는 넣지 않는다. */
export interface ApplicationItemOutput {
  readonly id: string;
  readonly name: string;
  readonly cohortId: string;
  readonly cohortLabel: string;
  readonly company?: string;
  readonly title?: string;
  readonly email: string;
  readonly status: Member['status'];
  readonly createdAt: Date;
}

export type ListApplicationsOutput = ApplicationItemOutput[];

/** 승인 대기와 반려 상태의 신청. 가입 시각 오름차순. */
export function createListApplications(deps: ListApplicationsDeps): UseCase<void, ListApplicationsOutput> {
  return {
    action: listApplicationsAction,
    async execute(viewer) {
      authorize(viewer, listApplicationsAction);
      const applications = await deps.members.listApplications();
      const labels = await loadCohortLabels(deps.cohorts);
      return applications.map((member) => {
        const item: ApplicationItemOutput = {
          id: member.id,
          name: member.name,
          cohortId: member.cohortId,
          cohortLabel: cohortLabelOf(labels, member.cohortId),
          email: member.email,
          status: member.status,
          createdAt: member.createdAt,
        };
        return {
          ...item,
          ...(member.company !== undefined && { company: member.company }),
          ...(member.title !== undefined && { title: member.title }),
        };
      });
    },
  };
}
