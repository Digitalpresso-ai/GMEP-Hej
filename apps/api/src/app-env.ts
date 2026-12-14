import type { AuthSession, MemberStatus, Viewer } from '@gmep-hej/core';

/** 요청 컨텍스트에 viewer 판정 미들웨어가 넣는 값 */
export interface AppVariables {
  viewer: Viewer;
  /** 회원 행이 없으면 null. 신청서 화면에서 대기와 반려를 구분한다. */
  memberStatus: MemberStatus | null;
  /** 확인을 통과한(갱신됐으면 갱신된) 세션. 비로그인이면 null. */
  session: AuthSession | null;
}

export interface AppEnv {
  Variables: AppVariables;
}
