import { z } from 'zod';

// 소식·Co-up 영역의 요청·응답 스키마. 값 목록은 core의 newsKinds·coupKinds·coupCategories·coupRecruitStatuses와 같다
// (apps/api/test/contract-values.test.ts가 확인한다).

export const NEWS_KINDS = ['press', 'investment'] as const;
export const newsKindSchema = z.enum(NEWS_KINDS);
export type NewsKind = z.infer<typeof newsKindSchema>;

export const COUP_KINDS = ['opportunity', 'achievement'] as const;
export const coupKindSchema = z.enum(COUP_KINDS);
export type CoupKind = z.infer<typeof coupKindSchema>;

export const COUP_CATEGORIES = [
  'government_support',
  'rnd',
  'consortium',
  'exhibition',
  'poc',
  'global_expansion',
  'joint_ir',
  'talent',
  'other',
] as const;
export const coupCategorySchema = z.enum(COUP_CATEGORIES);
export type CoupCategory = z.infer<typeof coupCategorySchema>;

export const COUP_RECRUIT_STATUSES = ['open', 'formed', 'closed'] as const;
export const coupRecruitStatusSchema = z.enum(COUP_RECRUIT_STATUSES);
export type CoupRecruitStatus = z.infer<typeof coupRecruitStatusSchema>;
