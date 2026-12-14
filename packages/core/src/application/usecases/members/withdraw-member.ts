import { Conflict, NotFound, Validation, isDomainError } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';

export const withdrawMemberAction = 'member.withdraw' as const;

export type WithdrawMemberDeps = Pick<UseCaseDependencies, 'members' | 'auth' | 'storage'>;

export interface WithdrawMemberInput {
  /** 본인 확인용 현재 비밀번호 */
  readonly currentPassword: string;
}

export const lastAdminWithdrawMessage = '마지막 관리자는 탈퇴할 수 없습니다. 다른 동문을 관리자로 지정한 뒤 탈퇴해 주세요.';
export const wrongPasswordMessage = '현재 비밀번호가 맞지 않습니다.';

/**
 * 프로필 사진 파일 → 인증 계정 → 회원 행 순서로 삭제한다.
 * 회원 행을 지우면 DB 외래키 규칙으로 게시물·회비 기록의 회원 참조가 null이 되고 관심 표시·함께한 동문 연결이 삭제된다.
 * 탈퇴자가 올린 활동사진·성과 사진 파일은 게시물이 남으므로 지우지 않는다.
 * 각 단계는 대상이 이미 없어도 성공하므로, 중간에 실패하면 같은 요청을 다시 실행할 수 있다.
 * 회원 행을 마지막에 지우는 이유: 앞 단계가 실패해도 회원 행이 남아 있어야 다시 로그인해 탈퇴를 이어 갈 수 있다.
 */
export function createWithdrawMember(deps: WithdrawMemberDeps): UseCase<WithdrawMemberInput, void> {
  return {
    action: withdrawMemberAction,
    async execute(viewer, input) {
      authorize(viewer, withdrawMemberAction);
      const memberId = viewerMemberId(viewer);
      const member = await deps.members.findById(memberId);
      if (member === null) throw new NotFound('회원 정보를 찾을 수 없습니다.');

      // countAdmins는 승인 상태의 관리자만 센다. 승인 취소된 관리자 플래그는 관리자 수에 들어가지 않는다.
      if (viewer.role === 'admin' && (await deps.members.countAdmins()) <= 1) throw new Conflict(lastAdminWithdrawMessage);

      let check;
      try {
        check = await deps.auth.signIn({ email: member.email, password: input.currentPassword });
      } catch (error) {
        // Unauthenticated를 그대로 내보내면 API가 401로 바꿔 web이 로그인 화면으로 이동한다. 입력 오류로 알린다.
        if (isDomainError(error) && error.code === 'unauthenticated') {
          throw new Validation(undefined, [{ path: 'currentPassword', message: wrongPasswordMessage }]);
        }
        throw error;
      }
      await deps.auth.signOut(check.session);

      if (member.photoPath !== null) await deps.storage.delete([member.photoPath]);
      await deps.auth.deleteAccount(member.id);
      await deps.members.delete(member.id);
    },
  };
}
