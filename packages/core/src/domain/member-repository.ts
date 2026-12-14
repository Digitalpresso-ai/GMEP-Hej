import type { Member } from './member';

/**
 * 구현이 지킬 동작은 test/support의 defineMemberRepositoryContract가 기준이다.
 * 목록은 createdAt 오름차순, 같으면 id 오름차순으로 돌려준다.
 */
export interface MemberRepository {
  findById(id: string): Promise<Member | null>;
  /** 정확히 일치하는 값만 찾는다. 호출하는 쪽이 normalizeEmail을 적용한다. */
  findByEmail(email: string): Promise<Member | null>;
  /** 승인된 회원(관리자 포함). 동문수첩과 홈에 쓴다. */
  listApproved(): Promise<Member[]>;
  /** 승인 대기와 반려 상태의 신청. 관리 화면은 listApproved와 함께 써서 승인 동문 탭까지 채운다. */
  listApplications(): Promise<Member[]>;
  countApproved(): Promise<number>;
  /** 승인 대기 신청 수. 관리 탭 배지에 쓴다. */
  countPending(): Promise<number>;
  /** 승인 상태이면서 isAdmin인 회원 수. 마지막 관리자 해제를 막는 데 쓴다. */
  countAdmins(): Promise<number>;
  /** 같은 id가 있으면 덮어쓴다. 다른 회원이 쓰는 이메일이면 Conflict를 발생시킨다. */
  save(member: Member): Promise<void>;
  /** 대상이 없어도 성공한다. 중간에 실패한 탈퇴를 다시 실행할 수 있게 한다. */
  delete(id: string): Promise<void>;
}
