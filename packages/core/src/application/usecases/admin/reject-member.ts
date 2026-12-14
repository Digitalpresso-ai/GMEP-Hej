import { NotFound } from '../../../domain/errors';
import { rejectMember, type MemberStatus } from '../../../domain/member';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';

export const rejectMemberAction = 'admin.rejectMember' as const;

export type RejectMemberDeps = Pick<UseCaseDependencies, 'members'>;

export interface RejectMemberInput {
  readonly memberId: string;
}

export interface RejectMemberOutput {
  readonly memberId: string;
  readonly status: MemberStatus;
}

/** 승인 대기 → 반려. 승인 대기가 아니면 Conflict. */
export function createRejectMember(deps: RejectMemberDeps): UseCase<RejectMemberInput, RejectMemberOutput> {
  return {
    action: rejectMemberAction,
    async execute(viewer, input) {
      authorize(viewer, rejectMemberAction);
      const member = await deps.members.findById(input.memberId);
      if (member === null) throw new NotFound('신청을 찾을 수 없습니다.');
      const rejected = rejectMember(member);
      await deps.members.save(rejected);
      return { memberId: rejected.id, status: rejected.status };
    },
  };
}
