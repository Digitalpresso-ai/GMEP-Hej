import type { Member } from './member';

// 역할별로 내보낼 수 있는 필드를 이름 목록으로 고정한다. 목록에 없는 필드는 결과에 들어가지 않는다.
// 값이 없는 선택 항목은 속성 자체를 넣지 않는다.

export const memberCardFields = [
  'id',
  'name',
  'cohortId',
  'company',
  'title',
  'field',
  'city',
  'offer',
  'photoPath',
] as const satisfies readonly (keyof Member)[];

export const memberProfileFields = [
  ...memberCardFields,
  'email',
  'phone',
  'link',
  'bio',
  'promo',
] as const satisfies readonly (keyof Member)[];

/** 동문수첩 카드(승인 동문 이상). 연락처가 없다. */
export type MemberCard = Pick<Member, (typeof memberCardFields)[number]>;

/** 프로필 상세(승인 동문 이상). 카드 필드와 연락처·소개. */
export type MemberProfileView = Pick<Member, (typeof memberProfileFields)[number]>;

/** 본인 신청서. 본인 레코드 전체이며 status로 대기·반려·승인을 구분한다. */
export type OwnApplicationView = Member;

/** 비로그인·승인 대기자용 홈 항목. 이름·사진·연락처가 없고 순번만 있다. */
export interface AnonymousMemberMarker {
  readonly seq: number;
}

function pick<K extends keyof Member>(member: Member, keys: readonly K[]): Pick<Member, K> {
  const result: Partial<Pick<Member, K>> = {};
  for (const key of keys) {
    if (member[key] !== undefined) result[key] = member[key];
  }
  return result as Pick<Member, K>;
}

export function toMemberCard(member: Member): MemberCard {
  return pick(member, memberCardFields);
}

export function toMemberProfile(member: Member): MemberProfileView {
  return pick(member, memberProfileFields);
}

export function toOwnApplication(member: Member): OwnApplicationView {
  return { ...member };
}

/** 회원 수만큼 1부터 순번을 매긴다. 회원 값은 순서 외에 쓰지 않는다. */
export function toAnonymousMemberMarkers(members: readonly Member[]): AnonymousMemberMarker[] {
  return members.map((_, index) => ({ seq: index + 1 }));
}
