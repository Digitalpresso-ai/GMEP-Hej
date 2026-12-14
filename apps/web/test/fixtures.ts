import type { ApplicationItem, Cohort, MemberCard, MemberProfile, MyApplicationResponse } from '@gmep-hej/contracts';

/** 화면 테스트용 가짜 데이터. 이름과 연락처는 모두 가짜다. */
export const COHORTS: Cohort[] = [
  { id: 'c2', label: 'Hej 2기 (2027)', sortOrder: 2 },
  { id: 'c1', label: 'Hej 1기 (2026)', sortOrder: 1 },
];

export const MEMBERS: MemberCard[] = [
  {
    id: 'm1',
    name: '홍길동',
    cohortId: 'c1',
    cohortLabel: 'Hej 1기 (2026)',
    company: '가나다로보틱스',
    title: '대표',
    field: '로봇',
    city: '서울',
    offer: '스마트팩토리 실증 현장 연결',
    photoUrl: null,
  },
  {
    id: 'm2',
    name: '김영수',
    cohortId: 'c2',
    cohortLabel: 'Hej 2기 (2027)',
    company: '라마바바이오',
    title: '연구소장',
    field: '바이오',
    city: '대전',
    offer: null,
    photoUrl: 'https://photos.example.test/m2.jpg',
  },
  {
    id: 'm3',
    name: '이수진',
    cohortId: 'c1',
    cohortLabel: 'Hej 1기 (2026)',
    company: null,
    title: null,
    field: '에너지',
    city: null,
    offer: null,
    photoUrl: null,
  },
];

export const PROFILE: MemberProfile = {
  ...(MEMBERS[0] as MemberCard),
  email: 'hong@example.test',
  phone: '010-0000-0000',
  link: 'https://hong.example.test',
  bio: '현장을 바꾸는 로봇을 만듭니다.',
  promo: '협동로봇 기반 조립 자동화 솔루션',
  offer: '스마트팩토리 실증 현장 연결',
};

export const APPLICATIONS: ApplicationItem[] = [
  {
    id: 'a1',
    name: '최민지',
    cohortId: 'c2',
    cohortLabel: 'Hej 2기 (2027)',
    company: '사아자소프트',
    title: '매니저',
    email: 'minji@example.test',
    status: 'pending',
    isAdmin: false,
    createdAt: '2026-12-01T09:00:00+09:00',
    approvedAt: null,
  },
  {
    id: 'a2',
    name: '정우성',
    cohortId: 'c1',
    cohortLabel: 'Hej 1기 (2026)',
    company: null,
    title: null,
    email: 'woo@example.test',
    status: 'rejected',
    isAdmin: false,
    createdAt: '2026-11-20T09:00:00+09:00',
    approvedAt: null,
  },
];

export const MY_APPLICATION: MyApplicationResponse = {
  id: 'm-pending',
  name: '홍길동',
  cohortId: 'c1',
  cohortLabel: 'Hej 1기 (2026)',
  company: '가나다로보틱스',
  title: null,
  field: null,
  city: null,
  offer: null,
  photoUrl: null,
  email: 'hong@example.test',
  phone: null,
  link: null,
  bio: null,
  promo: null,
  status: 'pending',
  isAdmin: false,
  createdAt: '2026-12-01T09:00:00+09:00',
  approvedAt: null,
};
