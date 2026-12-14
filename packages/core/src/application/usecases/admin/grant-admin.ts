import { NotFound } from '../../../domain/errors';
import { grantAdmin } from '../../../domain/member';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';

export const grantAdminAction = 'admin.grantAdmin' as const;

export type GrantAdminDeps = Pick<UseCaseDependencies, 'members'>;

export interface GrantAdminInput {
  readonly memberId: string;
}

export interface AdminFlagChangeOutput {
  readonly memberId: string;
  readonly isAdmin: boolean;
}

/** 승인 회원만 대상. 승인 대기·반려 회원이거나 이미 관리자이면 Conflict. */
export function createGrantAdmin(deps: GrantAdminDeps): UseCase<GrantAdminInput, AdminFlagChangeOutput> {
  return {
    action: grantAdminAction,
    async execute(viewer, input) {
      authorize(viewer, grantAdminAction);
      const member = await deps.members.findById(input.memberId);
      if (member === null) throw new NotFound('회원을 찾을 수 없습니다.');
      const granted = grantAdmin(member);
      await deps.members.save(granted);
      return { memberId: granted.id, isAdmin: granted.isAdmin };
    },
  };
}
