import type { Cohort } from '../../../domain/cohort';
import type { Member } from '../../../domain/member';
import type { MemberRepository } from '../../../domain/member-repository';

/** 관리 화면의 기수 한 줄. memberCount는 상태와 관계없이 그 기수를 쓰는 회원 수(삭제 가능 여부), approvedCount는 승인 동문 수다. */
export interface AdminCohortOutput extends Cohort {
  readonly memberCount: number;
  readonly approvedCount: number;
}

/** 승인 대기·반려 신청과 승인 회원을 합쳐 모든 회원을 읽는다. 회원 저장소에 전체 목록 메서드가 없어 두 목록을 합친다. */
export async function listAllMembers(members: MemberRepository): Promise<Member[]> {
  const [applications, approved] = await Promise.all([members.listApplications(), members.listApproved()]);
  return [...applications, ...approved];
}

export function toAdminCohorts(cohorts: readonly Cohort[], members: readonly Member[]): AdminCohortOutput[] {
  return cohorts.map((cohort) => {
    const using = members.filter((member) => member.cohortId === cohort.id);
    return {
      id: cohort.id,
      label: cohort.label,
      sortOrder: cohort.sortOrder,
      memberCount: using.length,
      approvedCount: using.filter((member) => member.status === 'approved').length,
    };
  });
}

/** 공백을 한 칸으로 줄이고 대소문자를 무시해 같은 이름인지 본다. */
export function sameCohortLabel(a: string, b: string): boolean {
  const normalize = (label: string) => label.trim().replace(/\s+/g, ' ').toLowerCase();
  return normalize(a) === normalize(b);
}

export const duplicateCohortMessage = '이미 있는 기수입니다.';
