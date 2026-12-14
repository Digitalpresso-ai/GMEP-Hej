import type { MemberStatus } from '../domain/member';
import type { MemberRepository } from '../domain/member-repository';
import { anonymousViewer, viewerOf, type Viewer } from '../domain/viewer';

export interface ResolvedViewer {
  readonly viewer: Viewer;
  /** 회원 행이 없으면 null. 반려된 회원은 역할이 pending이므로 신청서 화면은 이 값으로 대기와 반려를 구분한다. */
  readonly memberStatus: MemberStatus | null;
}

/**
 * API 미들웨어가 AuthGateway.verifySession으로 얻은 계정 ID를 넘긴다.
 * 인증 계정은 있지만 회원 행이 없으면(가입 도중 실패, 탈퇴 도중 실패) 비로그인과 같게 취급한다.
 */
export async function resolveViewer(accountId: string | null, members: MemberRepository): Promise<ResolvedViewer> {
  if (accountId === null) return { viewer: anonymousViewer, memberStatus: null };
  const member = await members.findById(accountId);
  return { viewer: viewerOf(member), memberStatus: member?.status ?? null };
}
