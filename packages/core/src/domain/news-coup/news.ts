import type { CalendarDate } from '../calendar-date';
import { compareIds, type AuthoredPost } from '../post';

export type NewsKind = 'press' | 'investment';

export const newsKinds: readonly NewsKind[] = ['press', 'investment'];

export const newsKindLabels: Readonly<Record<NewsKind, string>> = {
  press: '언론보도',
  investment: '투자유치',
};

/** 값이 없으면 속성이 없다(null을 쓰지 않는다). */
export interface NewsOptionalFields {
  /** 투자 단계·금액. 투자유치만 쓴다. 예: 'Pre-A 10억 원' */
  amount?: string;
  /** 관련 동문 표기. 회원 ID가 아닌 자유 입력 문자열이다. */
  relatedMembers?: string;
  /** 기사·보도자료 주소. https만 */
  url?: string;
  summary?: string;
}

/** 등록·수정 화면에서 받는 항목 */
export interface NewsContentFields extends NewsOptionalFields {
  kind: NewsKind;
  title: string;
  /** 언론보도는 매체, 투자유치는 투자사 */
  source: string;
  /** 기사 날짜 또는 투자 발표 날짜 */
  date: CalendarDate;
}

export interface NewsPost extends NewsContentFields, AuthoredPost {}

export const newsOptionalFieldNames = [
  'amount',
  'relatedMembers',
  'url',
  'summary',
] as const satisfies readonly (keyof NewsOptionalFields)[];

/** 종류에 맞지 않는 항목(언론보도의 금액)과 값이 없는 선택 항목은 빼고 복사한다. */
export function pickNewsContent(source: NewsContentFields): NewsContentFields {
  const content: NewsContentFields = { kind: source.kind, title: source.title, source: source.source, date: source.date };
  for (const key of newsOptionalFieldNames) {
    const value = source[key];
    if (value === undefined) continue;
    if (key === 'amount' && source.kind !== 'investment') continue;
    content[key] = value;
  }
  return content;
}

export interface NewNewsInput {
  readonly id: string;
  readonly authorId: string;
  readonly createdAt: Date;
  readonly content: NewsContentFields;
}

export function createNewsPost(input: NewNewsInput): NewsPost {
  return {
    id: input.id,
    ...pickNewsContent(input.content),
    authorId: input.authorId,
    hiddenAt: null,
    createdAt: input.createdAt,
  };
}

/** 작성자·숨김·생성 시각은 그대로 두고 내용만 바꾼다. */
export function updateNewsPost(post: NewsPost, content: NewsContentFields): NewsPost {
  return {
    id: post.id,
    ...pickNewsContent(content),
    authorId: post.authorId,
    hiddenAt: post.hiddenAt,
    createdAt: post.createdAt,
  };
}

/** 목록 순서: 날짜 최신순, 같으면 늦게 등록한 순, 같으면 id 오름차순. 저장소 구현도 이 순서로 돌려준다. */
export function compareNews(a: NewsPost, b: NewsPost): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  const created = b.createdAt.getTime() - a.createdAt.getTime();
  if (created !== 0) return created;
  return compareIds(a.id, b.id);
}

export type NewsCounts = Readonly<Record<NewsKind, number>>;
