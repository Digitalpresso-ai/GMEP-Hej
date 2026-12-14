import type { Member } from '../../../domain/member';
import { authorize } from '../../../domain/policy';
import { cohortLabelOf, loadCohortLabels } from '../members/member-output';
import type { UseCase, UseCaseDependencies } from '../types';

export const listApplicationsAction = 'admin.listApplications' as const;

export type ListApplicationsDeps = Pick<UseCaseDependencies, 'members' | 'cohorts'>;

/**
 * 관리자가 가입 이메일로 본인 여부를 확인한다. 연락처(전화·링크)는 넣지 않는다.
 * isAdmin으로 관리자 지정·해제 버튼을 고르고, 승인 시각은 승인된 회원에만 있다.
 */
export interface ApplicationItemOutput {
  readonly id: string;
  readonly name: string;
  readonly cohortId: string;
  readonly cohortLabel: string;
  readonly company?: string;
  readonly title?: string;
  readonly email: string;
  readonly status: Member['status'];
  readonly isAdmin: boolean;
  readonly createdAt: Date;
  readonly approvedAt?: Date;
}

export type ListApplicationsOutput = ApplicationItemOutput[];

/**
 * 관리 화면의 세 탭(승인 대기·반려·승인 동문)에 쓰는 목록.
 * 승인 대기와 반려 신청을 먼저, 승인된 회원(관리자 포함)을 그 뒤에 둔다. 각 묶음 안은 가입 시각 오름차순.
 */
export function createListApplications(deps: ListApplicationsDeps): UseCase<void, ListApplicationsOutput> {
  return {
    action: listApplicationsAction,
    async execute(viewer) {
      authorize(viewer, listApplicationsAction);
      const [applications, approved] = await Promise.all([
        deps.members.listApplications(),
        deps.members.listApproved(),
      ]);
      const labels = await loadCohortLabels(deps.cohorts);
      return [...applications, ...approved].map((member) => {
        const item: ApplicationItemOutput = {
          id: member.id,
          name: member.name,
          cohortId: member.cohortId,
          cohortLabel: cohortLabelOf(labels, member.cohortId),
          email: member.email,
          status: member.status,
          isAdmin: member.isAdmin,
          createdAt: member.createdAt,
        };
        return {
          ...item,
          ...(member.approvedAt !== null && { approvedAt: member.approvedAt }),
          ...(member.company !== undefined && { company: member.company }),
          ...(member.title !== undefined && { title: member.title }),
        };
      });
    },
  };
}
