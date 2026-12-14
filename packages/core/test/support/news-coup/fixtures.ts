import type { CoupAchievement, CoupInterest, CoupOpportunity } from '../../../src/domain/news-coup/coup';
import type { NewsPost } from '../../../src/domain/news-coup/news';
import { fixtureDate } from '../fixtures';

// 공개 저장소이므로 회사·매체·투자사 이름은 모두 가짜 값이다. 주소는 example.test(예약 TLD)를 쓴다.

/** n번째 날짜. 1 → '2026-03-01'. 28을 넘으면 다시 1일부터 */
export function fixtureCalendarDate(n: number, month = '2026-03'): string {
  return `${month}-${String(((n - 1) % 28) + 1).padStart(2, '0')}`;
}

/** 언론보도. 선택 항목을 모두 채운다(언론보도에는 금액이 없다). 작성자는 member-1 */
export function makeNewsPost(n: number, overrides: Partial<NewsPost> = {}): NewsPost {
  return {
    id: `news-${n}`,
    kind: 'press',
    title: `테스트회사${n}, 신제품 출시`,
    source: `테스트매체${n}`,
    date: fixtureCalendarDate(n),
    relatedMembers: `회원${n}(테스트회사${n})`,
    url: `https://news.example.test/articles/${n}`,
    summary: `소식${n}의 요약`,
    authorId: 'member-1',
    hiddenAt: null,
    createdAt: fixtureDate,
    ...overrides,
  };
}

/** 투자유치. 금액을 채운다. */
export function makeInvestmentNews(n: number, overrides: Partial<NewsPost> = {}): NewsPost {
  return makeNewsPost(n, {
    kind: 'investment',
    title: `테스트회사${n}, 시드 투자 유치`,
    source: `테스트벤처스${n}`,
    amount: 'Pre-A 10억 원',
    ...overrides,
  });
}

/** 필수 항목만 있는 언론보도 */
export function makeMinimalNewsPost(n: number, overrides: Partial<NewsPost> = {}): NewsPost {
  return {
    id: `news-${n}`,
    kind: 'press',
    title: `소식${n}`,
    source: `테스트매체${n}`,
    date: fixtureCalendarDate(n),
    authorId: 'member-1',
    hiddenAt: null,
    createdAt: fixtureDate,
    ...overrides,
  };
}

/** 모집 중인 기회. 선택 항목을 모두 채운다. 작성자는 member-1 */
export function makeCoupOpportunity(n: number, overrides: Partial<CoupOpportunity> = {}): CoupOpportunity {
  return {
    id: `coup-${n}`,
    kind: 'opportunity',
    title: `테스트 컨소시엄 과제 ${n}`,
    description: `기회${n}의 상세 내용`,
    url: `https://notice.example.test/${n}`,
    category: 'consortium',
    recruitStatus: 'open',
    partnerWanted: '센서 제작 가능 기업 1곳',
    program: '테스트 발주기관',
    deadline: fixtureCalendarDate(n, '2026-04'),
    ourRole: '주관기관',
    budget: '총 사업비 6억, 2년',
    authorId: 'member-1',
    hiddenAt: null,
    createdAt: fixtureDate,
    ...overrides,
  };
}

/** 필수 항목만 있는 기회 */
export function makeMinimalCoupOpportunity(n: number, overrides: Partial<CoupOpportunity> = {}): CoupOpportunity {
  return {
    id: `coup-${n}`,
    kind: 'opportunity',
    title: `기회${n}`,
    category: 'other',
    recruitStatus: 'open',
    partnerWanted: '파트너',
    authorId: 'member-1',
    hiddenAt: null,
    createdAt: fixtureDate,
    ...overrides,
  };
}

/** 성과. 함께한 동문은 member-1, member-2 */
export function makeCoupAchievement(n: number, overrides: Partial<CoupAchievement> = {}): CoupAchievement {
  return {
    id: `coup-${n}`,
    kind: 'achievement',
    title: `테스트회사${n}·테스트회사${n + 1} 컨소시엄 선정`,
    description: `성과${n}의 이야기`,
    url: `https://result.example.test/${n}`,
    result: '컨소시엄 R&D 선정',
    date: fixtureCalendarDate(n),
    partnerMemberIds: ['member-1', 'member-2'],
    externalPartners: '테스트대학교 산학협력단',
    photoPath: `coup-photos/member-1/file-${n}.jpg`,
    authorId: 'member-1',
    hiddenAt: null,
    createdAt: fixtureDate,
    ...overrides,
  };
}

export function makeCoupInterest(coupId: string, memberId: string, overrides: Partial<CoupInterest> = {}): CoupInterest {
  return { coupId, memberId, createdAt: fixtureDate, ...overrides };
}
