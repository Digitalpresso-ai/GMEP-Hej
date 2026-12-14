import { daysBetween, type CalendarDate } from '../calendar-date';
import { compareIds, type AuthoredPost } from '../post';

/** opportunity: 함께할 기회(파트너 찾기), achievement: 함께 해낸 성과 */
export type CoupKind = 'opportunity' | 'achievement';

export const coupKinds: readonly CoupKind[] = ['opportunity', 'achievement'];

export const coupKindLabels: Readonly<Record<CoupKind, string>> = {
  opportunity: '함께할 기회',
  achievement: '함께 해낸 성과',
};

export type CoupCategory =
  | 'government_support'
  | 'rnd'
  | 'consortium'
  | 'exhibition'
  | 'poc'
  | 'global_expansion'
  | 'joint_ir'
  | 'talent'
  | 'other';

/** 개발 요청서 2절의 순서 */
export const coupCategories: readonly CoupCategory[] = [
  'government_support',
  'rnd',
  'consortium',
  'exhibition',
  'poc',
  'global_expansion',
  'joint_ir',
  'talent',
  'other',
];

export const coupCategoryLabels: Readonly<Record<CoupCategory, string>> = {
  government_support: '정부지원사업',
  rnd: 'R&D·연구과제',
  consortium: '컨소시엄·공동입찰',
  exhibition: '전시회 공동 참가',
  poc: '실증·PoC 현장',
  global_expansion: '해외 진출 공동 추진',
  joint_ir: '공동 IR·데모데이',
  talent: '전문가·인력 연결',
  other: '기타',
};

export type CoupRecruitStatus = 'open' | 'formed' | 'closed';

/** 목록 정렬 순서이기도 하다. */
export const coupRecruitStatuses: readonly CoupRecruitStatus[] = ['open', 'formed', 'closed'];

export const coupRecruitStatusLabels: Readonly<Record<CoupRecruitStatus, string>> = {
  open: '모집 중',
  formed: '구성 완료',
  closed: '마감',
};

interface CoupPostBase extends AuthoredPost {
  /** 기회는 사업·과제명, 성과는 무엇을 함께 했는지 */
  title: string;
  /** 기회는 상세 내용, 성과는 이야기 */
  description?: string;
  /** 기회는 공고 주소, 성과는 관련 주소. https만 */
  url?: string;
}

export interface CoupOpportunity extends CoupPostBase {
  readonly kind: 'opportunity';
  category: CoupCategory;
  recruitStatus: CoupRecruitStatus;
  /** 찾는 파트너·역할 */
  partnerWanted: string;
  /** 주관·발주기관·행사명 */
  program?: string;
  /** 신청·제안 마감일 */
  deadline?: CalendarDate;
  /** 우리 쪽 역할 */
  ourRole?: string;
  /** 사업 규모 */
  budget?: string;
}

export interface CoupAchievement extends CoupPostBase {
  readonly kind: 'achievement';
  /** 성과 한 줄 */
  result: string;
  /** 성과 날짜 */
  date: CalendarDate;
  /**
   * 함께한 동문의 회원 ID. 저장한 순서대로 돌려준다.
   * 동문이 탈퇴하면 그 ID가 목록에서 빠진다(DB 외래키 cascade).
   */
  partnerMemberIds: string[];
  /** 함께한 동문 외 참여자(외부 기관 등) */
  externalPartners?: string;
  /** 대표 사진의 저장소 경로. coupPhotoPath 규칙 */
  photoPath: string | null;
}

export type CoupPost = CoupOpportunity | CoupAchievement;

export const coupOpportunityOptionalFieldNames = [
  'description',
  'url',
  'program',
  'deadline',
  'ourRole',
  'budget',
] as const satisfies readonly (keyof CoupOpportunity)[];

export const coupAchievementOptionalFieldNames = [
  'description',
  'url',
  'externalPartners',
] as const satisfies readonly (keyof CoupAchievement)[];

export function isCoupOpportunity(post: CoupPost): post is CoupOpportunity {
  return post.kind === 'opportunity';
}

export function isCoupAchievement(post: CoupPost): post is CoupAchievement {
  return post.kind === 'achievement';
}

function compareCreatedDesc(a: CoupPost, b: CoupPost): number {
  const created = b.createdAt.getTime() - a.createdAt.getTime();
  if (created !== 0) return created;
  return compareIds(a.id, b.id);
}

/**
 * 기회 목록 순서(시안의 sortOpp): 모집 중 → 구성 완료 → 마감, 같으면 마감일이 이른 순(마감일 없으면 뒤),
 * 같으면 늦게 등록한 순, 같으면 id 오름차순. 저장소 구현도 이 순서로 돌려준다.
 */
export function compareCoupOpportunities(a: CoupOpportunity, b: CoupOpportunity): number {
  const status = coupRecruitStatuses.indexOf(a.recruitStatus) - coupRecruitStatuses.indexOf(b.recruitStatus);
  if (status !== 0) return status;
  if (a.deadline !== b.deadline) {
    if (a.deadline === undefined) return 1;
    if (b.deadline === undefined) return -1;
    return a.deadline < b.deadline ? -1 : 1;
  }
  return compareCreatedDesc(a, b);
}

/** 성과 목록 순서: 성과 날짜 최신순, 같으면 늦게 등록한 순, 같으면 id 오름차순 */
export function compareCoupAchievements(a: CoupAchievement, b: CoupAchievement): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return compareCreatedDesc(a, b);
}

/** 마감일까지 남은 일수. 0은 오늘 마감, 음수는 마감일이 지난 것이다. today는 toCalendarDate(clock.now())로 얻는다. */
export function daysUntilDeadline(deadline: CalendarDate, today: CalendarDate): number {
  return daysBetween(today, deadline);
}

export interface CoupCounts {
  readonly opportunity: number;
  readonly achievement: number;
}

/** '함께하고 싶어요' 관심 표시. Co-up 하나에 회원 한 명이 한 번만 표시한다. */
export interface CoupInterest {
  readonly coupId: string;
  readonly memberId: string;
  readonly createdAt: Date;
}

/** 관심자 명단 순서: 먼저 표시한 순, 같으면 회원 id 오름차순 */
export function compareCoupInterests(a: CoupInterest, b: CoupInterest): number {
  const created = a.createdAt.getTime() - b.createdAt.getTime();
  if (created !== 0) return created;
  return compareIds(a.memberId, b.memberId);
}
