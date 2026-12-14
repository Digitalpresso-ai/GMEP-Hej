import { approveMember, grantAdmin, normalizeEmail, NotFound, type Clock, type UnitOfWork } from '@gmep-hej/core';

export interface GrantFirstAdminDeps {
  readonly unitOfWork: UnitOfWork;
  readonly clock: Clock;
}

export interface GrantFirstAdminResult {
  readonly memberId: string;
  /** 이번 실행에서 승인했는지. 이미 승인된 회원이면 false */
  readonly approved: boolean;
  /** 이번 실행에서 관리자로 지정했는지. 이미 관리자이면 false */
  readonly granted: boolean;
}

/**
 * 가입한 회원을 이메일로 찾아 승인하고 관리자로 지정한다. 관리자가 한 명도 없을 때 첫 관리자를 만드는 운영 작업이다.
 * 관리자 화면을 거치지 않으므로 권한 정책 표를 검사하지 않는다. DB 접속 권한이 있는 운영자만 실행할 수 있다.
 * 승인 메일은 보내지 않는다. 이미 승인·관리자인 회원에게 다시 실행해도 바뀌는 것이 없다.
 */
export async function grantFirstAdmin(deps: GrantFirstAdminDeps, email: string): Promise<GrantFirstAdminResult> {
  return deps.unitOfWork.run(async ({ members }) => {
    const member = await members.findByEmail(normalizeEmail(email));
    if (member === null) throw new NotFound('이 이메일로 가입한 회원이 없습니다. 먼저 가입한 뒤 다시 실행하세요.');

    const approved = member.status !== 'approved';
    // 승인한 관리자가 없으므로 승인자를 본인 ID로 기록한다.
    const afterApproval = approved ? approveMember(member, { adminId: member.id, at: deps.clock.now() }) : member;
    const granted = !afterApproval.isAdmin;
    const afterGrant = granted ? grantAdmin(afterApproval) : afterApproval;

    if (approved || granted) await members.save(afterGrant);
    return { memberId: member.id, approved, granted };
  });
}
