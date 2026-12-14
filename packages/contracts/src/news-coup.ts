import { z } from 'zod';
import { boundedString, httpsUrlSchema, idSchema, isoDateTimeSchema, MESSAGES, optionalText } from './common';
import { memberCardSchema, PHOTO_CONTENT_TYPES } from './members';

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

// ---------------------------------------------------------------------------
// 공통 입력 값

/** 이 영역에서만 쓰는 입력 오류 문구. 공통 문구는 common.ts의 MESSAGES를 쓴다. */
export const NEWS_COUP_MESSAGES = {
  newsKind: '종류를 선택해 주세요.',
  coupKind: '글 종류를 선택해 주세요.',
  category: '사업 유형을 선택해 주세요.',
  recruitStatus: '모집 상태를 선택해 주세요.',
  date: '날짜를 선택해 주세요.',
  partners: '함께한 동문을 한 명 이상 골라 주세요.',
  tooManyPartners: (max: number) => `함께한 동문은 ${max}명까지 고를 수 있습니다.`,
  photoPath: '사진을 다시 올려 주세요.',
} as const;

/** 시안 폼의 maxlength. 서버와 화면이 같은 값을 쓴다. */
export const NEWS_LIMITS = { title: 160, source: 60, amount: 40, relatedMembers: 80, url: 400, summary: 300 } as const;
export const COUP_LIMITS = {
  title: 120,
  program: 60,
  partnerWanted: 300,
  ourRole: 120,
  budget: 40,
  result: 40,
  externalPartners: 80,
  description: 800,
  url: 400,
  partners: 50,
} as const;

const calendarDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 'YYYY-MM-DD'이고 실제 있는 날짜인지(2월 30일 거부) */
export function isCalendarDateString(value: string): boolean {
  const match = calendarDatePattern.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 1000 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export const calendarDateSchema = z
  .string({ error: NEWS_COUP_MESSAGES.date })
  .trim()
  .refine(isCalendarDateString, { error: NEWS_COUP_MESSAGES.date });

/** 선택 날짜: 빈 문자열은 값 없음 */
const optionalCalendarDate = z
  .string({ error: NEWS_COUP_MESSAGES.date })
  .trim()
  .transform((v) => (v === '' ? undefined : v))
  .pipe(calendarDateSchema.optional())
  .optional();

/** 선택 https 주소(시안 maxlength 400). 빈 문자열은 값 없음 */
const optionalUrl = z
  .string({ error: MESSAGES.httpsUrl })
  .trim()
  .max(NEWS_LIMITS.url, { error: MESSAGES.tooLong(NEWS_LIMITS.url) })
  .transform((v) => (v === '' ? undefined : v))
  .pipe(httpsUrlSchema.optional())
  .optional();

// 응답에서 값이 없는 선택 필드는 null로 내보낸다.
const nullableText = z.string().nullable();

// ---------------------------------------------------------------------------
// 동문 소식

/** 소식 등록·수정 요청. 수정은 전체 교체라서 생략한 선택 항목은 값 없음으로 저장된다. 언론보도의 금액은 저장하지 않는다. */
export const newsInputSchema = z.object({
  kind: z.enum(NEWS_KINDS, { error: NEWS_COUP_MESSAGES.newsKind }),
  title: boundedString(1, NEWS_LIMITS.title),
  /** 언론보도는 매체, 투자유치는 투자사 */
  source: boundedString(1, NEWS_LIMITS.source),
  date: calendarDateSchema,
  amount: optionalText(NEWS_LIMITS.amount),
  relatedMembers: optionalText(NEWS_LIMITS.relatedMembers),
  url: optionalUrl,
  summary: optionalText(NEWS_LIMITS.summary),
});
export type NewsInput = z.input<typeof newsInputSchema>;
export type NewsInputParsed = z.infer<typeof newsInputSchema>;

/** 작성자 표시. 탈퇴한 작성자는 null이고 화면은 "탈퇴한 동문"으로 표시한다. */
export const postAuthorSchema = z.object({ id: idSchema, name: z.string(), company: nullableText });
export type PostAuthor = z.infer<typeof postAuthorSchema>;

export const newsItemSchema = z.object({
  id: idSchema,
  kind: newsKindSchema,
  title: z.string(),
  source: z.string(),
  date: z.string(),
  amount: nullableText,
  relatedMembers: nullableText,
  url: nullableText,
  summary: nullableText,
  author: postAuthorSchema.nullable(),
  createdAt: isoDateTimeSchema,
  /** 작성자 본인 또는 관리자. 버튼 표시용이며 판정은 API가 한다. */
  canEdit: z.boolean(),
});
export type NewsItem = z.infer<typeof newsItemSchema>;

export const newsListResponseSchema = z.array(newsItemSchema);
export type NewsListResponse = z.infer<typeof newsListResponseSchema>;

// ---------------------------------------------------------------------------
// Co-up

export const coupOpportunityInputSchema = z.object({
  kind: z.literal('opportunity', { error: NEWS_COUP_MESSAGES.coupKind }),
  /** 사업·과제명 */
  title: boundedString(1, COUP_LIMITS.title),
  category: z.enum(COUP_CATEGORIES, { error: NEWS_COUP_MESSAGES.category }),
  recruitStatus: z.enum(COUP_RECRUIT_STATUSES, { error: NEWS_COUP_MESSAGES.recruitStatus }).default('open'),
  /** 찾는 파트너·역할 */
  partnerWanted: boundedString(1, COUP_LIMITS.partnerWanted),
  /** 주관·발주기관·행사명 */
  program: optionalText(COUP_LIMITS.program),
  /** 신청·제안 마감 */
  deadline: optionalCalendarDate,
  ourRole: optionalText(COUP_LIMITS.ourRole),
  budget: optionalText(COUP_LIMITS.budget),
  /** 상세 내용 */
  description: optionalText(COUP_LIMITS.description),
  /** 공고 링크 */
  url: optionalUrl,
});

export const coupAchievementInputSchema = z.object({
  kind: z.literal('achievement', { error: NEWS_COUP_MESSAGES.coupKind }),
  /** 무엇을 함께 했는지 */
  title: boundedString(1, COUP_LIMITS.title),
  /** 성과 한 줄 */
  result: boundedString(1, COUP_LIMITS.result),
  date: calendarDateSchema,
  /** 함께한 동문의 회원 ID. 승인된 동문만 받는다. */
  partnerMemberIds: z
    .array(idSchema, { error: NEWS_COUP_MESSAGES.partners })
    .min(1, { error: NEWS_COUP_MESSAGES.partners })
    .max(COUP_LIMITS.partners, { error: NEWS_COUP_MESSAGES.tooManyPartners(COUP_LIMITS.partners) }),
  /** 함께한 외부 기관 */
  externalPartners: optionalText(COUP_LIMITS.externalPartners),
  /** 이야기 */
  description: optionalText(COUP_LIMITS.description),
  /** 관련 링크 */
  url: optionalUrl,
  /**
   * 성과 사진 업로드 주소 요청이 돌려준 경로. null이면 사진을 지운다.
   * 응답에 저장소 경로가 없으므로, 수정할 때 생략하면 지금 사진을 유지한다. 등록할 때 생략하면 사진이 없다.
   */
  photoPath: z
    .string({ error: NEWS_COUP_MESSAGES.photoPath })
    .min(1, { error: NEWS_COUP_MESSAGES.photoPath })
    .max(300, { error: NEWS_COUP_MESSAGES.photoPath })
    .nullable()
    .optional(),
});

/** Co-up 등록·수정 요청. 수정은 전체 교체이고 구분(kind)은 등록할 때와 같아야 한다. */
export const coupInputSchema = z.discriminatedUnion('kind', [coupOpportunityInputSchema, coupAchievementInputSchema], {
  error: NEWS_COUP_MESSAGES.coupKind,
});
export type CoupInput = z.input<typeof coupInputSchema>;
export type CoupInputParsed = z.infer<typeof coupInputSchema>;
export type CoupOpportunityInput = z.input<typeof coupOpportunityInputSchema>;
export type CoupAchievementInput = z.input<typeof coupAchievementInputSchema>;

/** 글쓴이·함께한 동문. 이름·회사와 프로필 사진 조회 주소만 있다. */
export const coupPersonSchema = postAuthorSchema.extend({ photoUrl: z.string().nullable() });
export type CoupPerson = z.infer<typeof coupPersonSchema>;

export const coupOpportunitySchema = z.object({
  id: idSchema,
  kind: z.literal('opportunity'),
  title: z.string(),
  category: coupCategorySchema,
  recruitStatus: coupRecruitStatusSchema,
  partnerWanted: z.string(),
  program: nullableText,
  deadline: nullableText,
  ourRole: nullableText,
  budget: nullableText,
  description: nullableText,
  url: nullableText,
  author: coupPersonSchema.nullable(),
  createdAt: isoDateTimeSchema,
  interestCount: z.number().int().nonnegative(),
  interestedByMe: z.boolean(),
  /** 마감일까지 남은 일수. 0은 오늘 마감, 음수는 지남, 마감일이 없으면 null */
  daysUntilDeadline: z.number().int().nullable(),
  canEdit: z.boolean(),
  /** 본인 글. 본인 글에는 관심 표시 버튼을 두지 않는다. */
  isMine: z.boolean(),
});
export type CoupOpportunity = z.infer<typeof coupOpportunitySchema>;

export const coupAchievementSchema = z.object({
  id: idSchema,
  kind: z.literal('achievement'),
  title: z.string(),
  result: z.string(),
  date: z.string(),
  description: nullableText,
  url: nullableText,
  externalPartners: nullableText,
  partners: z.array(coupPersonSchema),
  /** 성과 사진의 조회 주소. 저장소 경로는 내보내지 않는다. */
  photoUrl: z.string().nullable(),
  author: coupPersonSchema.nullable(),
  createdAt: isoDateTimeSchema,
  canEdit: z.boolean(),
});
export type CoupAchievement = z.infer<typeof coupAchievementSchema>;

export const coupPostSchema = z.discriminatedUnion('kind', [coupOpportunitySchema, coupAchievementSchema]);
export type CoupPost = z.infer<typeof coupPostSchema>;

export const coupOpportunityListResponseSchema = z.array(coupOpportunitySchema);
export type CoupOpportunityListResponse = z.infer<typeof coupOpportunityListResponseSchema>;

export const coupAchievementListResponseSchema = z.array(coupAchievementSchema);
export type CoupAchievementListResponse = z.infer<typeof coupAchievementListResponseSchema>;

export const coupInterestResponseSchema = z.object({
  interested: z.boolean(),
  interestCount: z.number().int().nonnegative(),
});
export type CoupInterestResponse = z.infer<typeof coupInterestResponseSchema>;

/** 관심자 한 명. 연락처는 없다. */
export const coupInterestedMemberSchema = z.object({
  memberId: idSchema,
  name: z.string(),
  company: nullableText,
  title: nullableText,
  interestedAt: isoDateTimeSchema,
});
export type CoupInterestedMember = z.infer<typeof coupInterestedMemberSchema>;

export const coupInterestedListResponseSchema = z.array(coupInterestedMemberSchema);
export type CoupInterestedListResponse = z.infer<typeof coupInterestedListResponseSchema>;

/** 성과 사진 업로드 주소 요청. 응답은 photoUploadResponseSchema와 같다. */
export const coupPhotoUploadRequestSchema = z.object({
  contentType: z.enum(PHOTO_CONTENT_TYPES, { error: 'JPG, PNG, WebP 사진만 올릴 수 있습니다.' }),
});
export type CoupPhotoUploadRequest = z.infer<typeof coupPhotoUploadRequestSchema>;

// ---------------------------------------------------------------------------
// 홈 요약(승인 동문 이상)

export const homeNewsSchema = newsItemSchema.pick({
  id: true,
  kind: true,
  title: true,
  source: true,
  date: true,
  amount: true,
  relatedMembers: true,
  url: true,
  summary: true,
});
export type HomeNews = z.infer<typeof homeNewsSchema>;

export const homeOpportunitySchema = coupOpportunitySchema.pick({
  id: true,
  title: true,
  category: true,
  recruitStatus: true,
  partnerWanted: true,
  program: true,
  budget: true,
  deadline: true,
  daysUntilDeadline: true,
});
export type HomeOpportunity = z.infer<typeof homeOpportunitySchema>;

export const homePhotoSchema = z.object({ id: idSchema, eventName: z.string(), photoUrl: z.string().nullable() });
export type HomePhoto = z.infer<typeof homePhotoSchema>;

export const homeSummaryResponseSchema = z.object({
  counts: z.object({
    members: z.number().int().nonnegative(),
    press: z.number().int().nonnegative(),
    investment: z.number().int().nonnegative(),
    /** 기회와 성과를 합친 수 */
    coup: z.number().int().nonnegative(),
  }),
  recentNews: z.array(homeNewsSchema),
  openOpportunities: z.array(homeOpportunitySchema),
  /** 최근에 승인된 순(최대 20명). 명부 카드 필드만 있다. */
  recentMembers: z.array(memberCardSchema),
  recentPhotos: z.array(homePhotoSchema),
});
export type HomeSummaryResponse = z.infer<typeof homeSummaryResponseSchema>;
