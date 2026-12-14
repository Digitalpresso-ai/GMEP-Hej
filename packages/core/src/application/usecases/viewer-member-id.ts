import { Unauthenticated } from '../../domain/errors';
import type { Viewer } from '../../domain/viewer';

/** 로그인이 필요한 행동을 authorize로 통과한 뒤 회원 ID를 꺼낸다. 타입을 좁히려는 용도이고 정상 경로에서는 발생하지 않는다. */
export function viewerMemberId(viewer: Viewer): string {
  if (viewer.memberId === null) throw new Unauthenticated();
  return viewer.memberId;
}
