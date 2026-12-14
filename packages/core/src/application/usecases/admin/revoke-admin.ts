import { Conflict, NotFound } from '../../../domain/errors';
import { revokeAdmin } from '../../../domain/member';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';
import type { AdminFlagChangeOutput } from './grant-admin';

export const revokeAdminAction = 'admin.revokeAdmin' as const;

export type RevokeAdminDeps = Pick<UseCaseDependencies, 'unitOfWork'>;

export interface RevokeAdminInput {
  readonly memberId: string;
}

export const selfRevokeMessage = '자기 자신의 관리자 권한은 해제할 수 없습니다.';
export const lastAdminMessage = '마지막 관리자는 해제할 수 없습니다.';

/** 관리자 수 확인과 저장을 한 트랜잭션에서 실행한다. */
export function createRevokeAdmin(deps: RevokeAdminDeps): UseCase<RevokeAdminInput, AdminFlagChangeOutput> {
  return {
    action: revokeAdminAction,
    async execute(viewer, input) {
      authorize(viewer, revokeAdminAction);
      if (input.memberId === viewerMemberId(viewer)) throw new Conflict(selfRevokeMessage);
      return deps.unitOfWork.run(async ({ members }) => {
        const member = await members.findById(input.memberId);
        if (member === null) throw new NotFound('회원을 찾을 수 없습니다.');
        const revoked = revokeAdmin(member);
        if ((await members.countAdmins()) <= 1) throw new Conflict(lastAdminMessage);
        await members.save(revoked);
        return { memberId: revoked.id, isAdmin: revoked.isAdmin };
      });
    },
  };
}
