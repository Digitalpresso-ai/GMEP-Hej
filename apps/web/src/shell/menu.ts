import type { MeResponse } from '@gmep-hej/contracts';
import { isAdmin, isMemberRole } from '../session/session';

export type MenuItem = {
  to: string;
  label: string;
  /** 화면 표시용 조건. 권한 판정은 API가 한다. */
  visible: (me: MeResponse) => boolean;
};

const always = () => true;

/**
 * 시안의 머리 영역 메뉴 순서. 비로그인과 승인 대기자는 게시물을 볼 수 없으므로 홈만 보인다.
 * 나머지 메뉴는 승인 동문·관리자, 관리는 관리자에게만 보인다.
 */
export const MENU: readonly MenuItem[] = [
  { to: '/', label: '홈', visible: always },
  { to: '/members', label: '동문수첩', visible: isMemberRole },
  { to: '/news', label: '동문 소식', visible: isMemberRole },
  { to: '/coup', label: 'Co-up', visible: isMemberRole },
  { to: '/photos', label: '활동사진', visible: isMemberRole },
  { to: '/bylaws', label: '정관', visible: isMemberRole },
  { to: '/dues', label: '회비', visible: isMemberRole },
  { to: '/admin', label: '관리', visible: isAdmin },
];

export type JoinAction = { label: string; primary: boolean };

/**
 * 시안 renderJoin(): 가입 상태 버튼 문구. 승인 대기 중일 때만 외곽선 버튼이다.
 * 반려(status 'rejected')는 시안에 없는 상태라 신청서를 고쳐 다시 내도록 안내한다.
 */
export function joinActionOf(me: MeResponse): JoinAction {
  if (me.role === 'anon') return { label: '회원가입', primary: true };
  if (me.role === 'pending') {
    return me.status === 'rejected'
      ? { label: '신청 내용 수정', primary: true }
      : { label: '승인 대기 중', primary: false };
  }
  return { label: '내 정보 수정', primary: true };
}
