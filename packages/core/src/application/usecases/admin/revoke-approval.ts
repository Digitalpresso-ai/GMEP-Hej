import { NotFound } from '../../../domain/errors';
import { revokeApproval, type MemberStatus } from '../../../domain/member';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';

export const revokeApprovalAction = 'admin.revokeApproval' as const;

export type RevokeApprovalDeps = Pick<UseCaseDependencies, 'members'>;

export interface RevokeApprovalInput {
  readonly memberId: string;
}

export interface RevokeApprovalOutput {
  readonly memberId: string;
  readonly status: MemberStatus;
}

/** 승인 → 승인 대기. 승인 회원이 아니거나 관리자이면 Conflict(관리자는 먼저 관리자 해제). */
export function createRevokeApproval(deps: RevokeApprovalDeps): UseCase<RevokeApprovalInput, RevokeApprovalOutput> {
  return {
    action: revokeApprovalAction,
    async execute(viewer, input) {
      authorize(viewer, revokeApprovalAction);
      const member = await deps.members.findById(input.memberId);
      if (member === null) throw new NotFound('회원을 찾을 수 없습니다.');
      const revoked = revokeApproval(member);
      await deps.members.save(revoked);
      return { memberId: revoked.id, status: revoked.status };
    },
  };
}
