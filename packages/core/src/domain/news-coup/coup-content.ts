import type { CalendarDate } from '../calendar-date';
import {
  coupAchievementOptionalFieldNames,
  coupOpportunityOptionalFieldNames,
  type CoupAchievement,
  type CoupCategory,
  type CoupOpportunity,
  type CoupPost,
  type CoupRecruitStatus,
} from './coup';

// 등록·수정 화면에서 받는 Co-up 항목. 값이 없는 선택 항목은 속성이 없다(null을 쓰지 않는다).

export interface CoupOpportunityContent {
  readonly kind: 'opportunity';
  title: string;
  category: CoupCategory;
  recruitStatus: CoupRecruitStatus;
  partnerWanted: string;
  description?: string;
  url?: string;
  program?: string;
  deadline?: CalendarDate;
  ourRole?: string;
  budget?: string;
}

export interface CoupAchievementContent {
  readonly kind: 'achievement';
  title: string;
  result: string;
  date: CalendarDate;
  partnerMemberIds: string[];
  description?: string;
  url?: string;
  externalPartners?: string;
  photoPath: string | null;
}

export type CoupContent = CoupOpportunityContent | CoupAchievementContent;

/** 종류에 맞는 항목과 값이 있는 선택 항목만 복사한다. 입력에 섞인 다른 속성(작성자, 숨김 등)은 복사하지 않는다. */
export function pickCoupContent(source: CoupContent): CoupContent {
  if (source.kind === 'opportunity') {
    const content: CoupOpportunityContent = {
      kind: 'opportunity',
      title: source.title,
      category: source.category,
      recruitStatus: source.recruitStatus,
      partnerWanted: source.partnerWanted,
    };
    for (const key of coupOpportunityOptionalFieldNames) {
      const value = source[key];
      if (value !== undefined) content[key] = value;
    }
    return content;
  }
  const content: CoupAchievementContent = {
    kind: 'achievement',
    title: source.title,
    result: source.result,
    date: source.date,
    partnerMemberIds: [...source.partnerMemberIds],
    photoPath: source.photoPath,
  };
  for (const key of coupAchievementOptionalFieldNames) {
    const value = source[key];
    if (value !== undefined) content[key] = value;
  }
  return content;
}

export interface NewCoupInput {
  readonly id: string;
  readonly authorId: string;
  readonly createdAt: Date;
  readonly content: CoupContent;
}

function withMeta(
  content: CoupContent,
  meta: { id: string; authorId: string | null; hiddenAt: Date | null; createdAt: Date },
): CoupPost {
  const picked = pickCoupContent(content);
  if (picked.kind === 'opportunity') return { ...picked, ...meta } satisfies CoupOpportunity;
  return { ...picked, ...meta } satisfies CoupAchievement;
}

export function createCoupPost(input: NewCoupInput): CoupPost {
  return withMeta(input.content, { id: input.id, authorId: input.authorId, hiddenAt: null, createdAt: input.createdAt });
}

/** 작성자·숨김·생성 시각은 그대로 두고 내용만 바꾼다. 구분(기회·성과)은 바꿀 수 없다. */
export function updateCoupPost(post: CoupPost, content: CoupContent): CoupPost {
  if (post.kind !== content.kind) throw new RangeError('Co-up 구분은 바꿀 수 없습니다.');
  return withMeta(content, { id: post.id, authorId: post.authorId, hiddenAt: post.hiddenAt, createdAt: post.createdAt });
}
