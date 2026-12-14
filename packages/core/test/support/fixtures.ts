import type { Cohort } from '../../src/domain/cohort';
import type { Member } from '../../src/domain/member';

// 공개 저장소이므로 이름·이메일·전화번호는 모두 가짜 값이다. 도메인은 example.test(예약 TLD)를 쓴다.

export const fixtureDate = new Date('2026-01-01T00:00:00.000Z');

/** 개발 요청서 3-1의 초기 기수 두 개와 같은 모양의 값 */
export const fixtureCohorts: readonly Cohort[] = [
  { id: 'cohort-1', label: 'Hej 1기 (2026)', sortOrder: 1 },
  { id: 'cohort-2', label: 'Hej 2기 (2027)', sortOrder: 2 },
];

export function makeCohort(n: number, overrides: Partial<Cohort> = {}): Cohort {
  return { id: `cohort-${n}`, label: `테스트 ${n}기`, sortOrder: n, ...overrides };
}

/** 승인 대기 상태의 회원. 선택 항목을 모두 채운다. */
export function makeMember(n: number, overrides: Partial<Member> = {}): Member {
  const digits = String(n).padStart(4, '0');
  return {
    id: `member-${n}`,
    name: `회원${n}`,
    cohortId: 'cohort-1',
    company: `테스트회사${n}`,
    title: '대표',
    field: '제조',
    city: '서울',
    email: `member${n}@example.test`,
    phone: `010-0000-${digits}`,
    link: `https://example.test/member${n}`,
    bio: `회원${n}의 한 줄 소개`,
    promo: `테스트회사${n}의 제품 소개`,
    offer: `회원${n}의 협업 역량`,
    photoPath: `members/member-${n}/profile.jpg`,
    status: 'pending',
    isAdmin: false,
    consentAt: fixtureDate,
    createdAt: fixtureDate,
    approvedAt: null,
    approvedBy: null,
    ...overrides,
  };
}

export function makeApprovedMember(n: number, overrides: Partial<Member> = {}): Member {
  return makeMember(n, { status: 'approved', approvedAt: fixtureDate, approvedBy: 'member-admin', ...overrides });
}

export function makeAdminMember(n: number, overrides: Partial<Member> = {}): Member {
  return makeApprovedMember(n, { isAdmin: true, ...overrides });
}

/** 필수 항목만 있는 회원 */
export function makeMinimalMember(n: number, overrides: Partial<Member> = {}): Member {
  return {
    id: `member-${n}`,
    name: `회원${n}`,
    cohortId: 'cohort-1',
    email: `member${n}@example.test`,
    photoPath: null,
    status: 'pending',
    isAdmin: false,
    consentAt: fixtureDate,
    createdAt: fixtureDate,
    approvedAt: null,
    approvedBy: null,
    ...overrides,
  };
}
