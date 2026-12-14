import type { CoupAchievement, CoupOpportunity, HomeSummaryResponse, NewsItem } from '@gmep-hej/contracts';

// 소식·Co-up·홈 화면 테스트용 가짜 데이터. 이름·회사는 모두 가짜 값이다.
// ME.approved의 memberId는 m-approved, ME.admin은 m-admin이다.

const author = { id: 'm-approved', name: '회원1', company: '테스트회사1' };
const otherAuthor = { id: 'm-other', name: '회원2', company: null };

export const NEWS: NewsItem[] = [
  {
    id: 'n1',
    kind: 'investment',
    title: '테스트회사1, 시드 투자 유치',
    source: '테스트벤처스',
    date: '2026-03-05',
    amount: 'Pre-A 10억 원',
    relatedMembers: '회원1(테스트회사1)',
    url: 'https://news.example.test/1',
    summary: '투자 요약',
    author,
    createdAt: '2026-03-05T00:00:00.000Z',
    canEdit: true,
  },
  {
    id: 'n2',
    kind: 'press',
    title: '테스트회사2, 신제품 출시',
    source: '테스트신문',
    date: '2026-03-01',
    amount: null,
    relatedMembers: null,
    url: null,
    summary: null,
    author: null,
    createdAt: '2026-03-01T00:00:00.000Z',
    canEdit: false,
  },
];

const person = (p: { id: string; name: string; company: string | null }) => ({ ...p, photoUrl: null });

export const OPPORTUNITIES: CoupOpportunity[] = [
  {
    id: 'c1',
    kind: 'opportunity',
    title: '테스트 R&D 컨소시엄',
    category: 'rnd',
    recruitStatus: 'open',
    partnerWanted: '센서 제작 기업 1곳',
    program: '테스트 발주기관',
    deadline: '2026-04-12',
    ourRole: '주관기관',
    budget: '총 사업비 6억',
    description: '상세 내용',
    url: 'https://notice.example.test/1',
    author: person(otherAuthor),
    createdAt: '2026-03-01T00:00:00.000Z',
    interestCount: 1,
    interestedByMe: false,
    daysUntilDeadline: 2,
    canEdit: false,
    isMine: false,
  },
  {
    id: 'c2',
    kind: 'opportunity',
    title: '테스트 전시회 공동관',
    category: 'exhibition',
    recruitStatus: 'open',
    partnerWanted: '공동 참가 기업',
    program: null,
    deadline: null,
    ourRole: null,
    budget: null,
    description: null,
    url: null,
    author: person(author),
    createdAt: '2026-03-02T00:00:00.000Z',
    interestCount: 2,
    interestedByMe: false,
    daysUntilDeadline: null,
    canEdit: true,
    isMine: true,
  },
  {
    id: 'c3',
    kind: 'opportunity',
    title: '마감된 과제',
    category: 'rnd',
    recruitStatus: 'closed',
    partnerWanted: '파트너',
    program: null,
    deadline: '2026-01-01',
    ourRole: null,
    budget: null,
    description: null,
    url: null,
    author: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    interestCount: 0,
    interestedByMe: false,
    daysUntilDeadline: -99,
    canEdit: false,
    isMine: false,
  },
];

export const ACHIEVEMENTS: CoupAchievement[] = [
  {
    id: 'c9',
    kind: 'achievement',
    title: '테스트회사1·테스트회사2 컨소시엄 선정',
    result: '컨소시엄 선정',
    date: '2026-03-09',
    description: '이야기',
    url: null,
    externalPartners: '테스트대학교',
    partners: [person(author), person(otherAuthor)],
    photoUrl: null,
    author: person(author),
    createdAt: '2026-03-09T00:00:00.000Z',
    canEdit: true,
  },
];

export const HOME: HomeSummaryResponse = {
  counts: { members: 3, press: 1, investment: 1, coup: 4 },
  recentNews: NEWS.map(({ author: _a, createdAt: _c, canEdit: _e, ...rest }) => rest),
  openOpportunities: [
    {
      id: 'c1',
      title: '테스트 R&D 컨소시엄',
      category: 'rnd',
      recruitStatus: 'open',
      partnerWanted: '센서 제작 기업 1곳',
      program: '테스트 발주기관',
      budget: null,
      deadline: '2026-04-12',
      daysUntilDeadline: 0,
    },
  ],
  recentMembers: [
    {
      id: 'm-new',
      name: '회원3',
      cohortId: 'c1',
      cohortLabel: 'Hej 1기 (2026)',
      company: '테스트회사3',
      title: null,
      field: null,
      city: null,
      offer: null,
      photoUrl: null,
    },
  ],
  recentPhotos: [{ id: 'p1', eventName: '테스트 송년회', photoUrl: 'https://storage.example.test/view/p1' }],
};
