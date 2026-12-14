import { z } from 'zod';
import { idSchema, isoDateTimeSchema, MESSAGES, optionalText } from './common';

// 정관·회비·기수 관리 영역의 요청·응답 스키마.

/** 이 영역에서만 쓰는 입력 오류 문구 */
export const BYLAWS_DUES_MESSAGES = {
  yearMonth: '월 형식(YYYY-MM)을 확인해 주세요.',
  bylawsText: '정관 전문을 입력해 주세요.',
  bylawsTooLong: (max: number) => `정관 전문은 ${max.toLocaleString('ko-KR')}자 이하로 입력해 주세요.`,
  baseVersion: '개정할 판 번호를 확인해 주세요.',
  monthlyAmount: '월회비는 0원 이상의 정수로 입력해 주세요.',
  monthlyAmountTooLarge: (max: number) => `월회비는 ${max.toLocaleString('ko-KR')}원 이하로 입력해 주세요.`,
  accountIncomplete: '계좌를 안내하려면 은행, 예금주, 계좌번호를 모두 입력해 주세요.',
  cohortLabel: '기수 이름을 입력해 주세요.',
  cohortOrder: '기수 순서를 확인해 주세요.',
  paid: '납부 여부를 확인해 주세요.',
} as const;

/** 회비 월. 'YYYY-MM' */
export const yearMonthSchema = z
  .string({ error: BYLAWS_DUES_MESSAGES.yearMonth })
  .regex(/^[0-9]{4}-(0[1-9]|1[0-2])$/, { error: BYLAWS_DUES_MESSAGES.yearMonth });
export type YearMonth = z.infer<typeof yearMonthSchema>;

// ---------------------------------------------------------------- 정관

/** 정관 전문 길이 상한. 초안은 약 2,000자이고 개정으로 늘어날 여지를 둔다. */
export const BYLAWS_TEXT_MAX_LENGTH = 50_000;
export const BYLAWS_REVISION_NOTE_MAX_LENGTH = 100;

export const bylawsChapterSchema = z.object({
  type: z.literal('chapter'),
  /** 부칙은 null */
  number: z.number().int().nullable(),
  title: z.string(),
});

export const bylawsArticleSchema = z.object({
  type: z.literal('article'),
  number: z.number().int(),
  subNumber: z.number().int().nullable(),
  /** '제9조', '제9조의2' */
  heading: z.string(),
  /** 괄호 안의 조 제목. 없으면 빈 문자열 */
  title: z.string(),
  body: z.string(),
});

export const bylawsParagraphSchema = z.object({
  type: z.literal('paragraph'),
  body: z.string(),
});

export const bylawsBlockSchema = z.discriminatedUnion('type', [
  bylawsChapterSchema,
  bylawsArticleSchema,
  bylawsParagraphSchema,
]);
export type BylawsBlock = z.infer<typeof bylawsBlockSchema>;
export type BylawsChapter = z.infer<typeof bylawsChapterSchema>;
export type BylawsArticle = z.infer<typeof bylawsArticleSchema>;

/** 최신 판. 화면은 blocks로 목차와 본문을 그리고, text는 개정 대화상자의 초기값으로 쓴다. */
export const bylawsResponseSchema = z.object({
  version: z.number().int().positive(),
  text: z.string(),
  /** 제정·개정 내역 표기. 예: '2026.12.14 제정' */
  revisionNote: z.string().nullable(),
  revisedAt: isoDateTimeSchema,
  articleCount: z.number().int().nonnegative(),
  blocks: z.array(bylawsBlockSchema),
});
export type BylawsResponse = z.infer<typeof bylawsResponseSchema>;

export const bylawsRevisionSummarySchema = z.object({
  version: z.number().int().positive(),
  revisionNote: z.string().nullable(),
  revisedAt: isoDateTimeSchema,
});
export type BylawsRevisionSummary = z.infer<typeof bylawsRevisionSummarySchema>;

/** 최신 판이 먼저 */
export const bylawsRevisionListResponseSchema = z.array(bylawsRevisionSummarySchema);
export type BylawsRevisionListResponse = z.infer<typeof bylawsRevisionListResponseSchema>;

/**
 * 개정 요청. baseVersion은 개정 화면을 열 때 본 최신 판 번호(판이 없으면 0)다.
 * 그사이 다른 관리자가 개정했으면 409로 거부된다.
 */
export const reviseBylawsRequestSchema = z.object({
  text: z
    .string({ error: BYLAWS_DUES_MESSAGES.bylawsText })
    .trim()
    .min(1, { error: BYLAWS_DUES_MESSAGES.bylawsText })
    .max(BYLAWS_TEXT_MAX_LENGTH, { error: BYLAWS_DUES_MESSAGES.bylawsTooLong(BYLAWS_TEXT_MAX_LENGTH) }),
  revisionNote: optionalText(BYLAWS_REVISION_NOTE_MAX_LENGTH),
  baseVersion: z
    .number({ error: BYLAWS_DUES_MESSAGES.baseVersion })
    .int({ error: BYLAWS_DUES_MESSAGES.baseVersion })
    .nonnegative({ error: BYLAWS_DUES_MESSAGES.baseVersion }),
});
export type ReviseBylawsRequest = z.input<typeof reviseBylawsRequestSchema>;

// ---------------------------------------------------------------- 회비

export const MONTHLY_DUES_MAX_WON = 10_000_000;

/** 회비 안내 설정. 값이 없는 선택 항목은 null. 관리자가 저장한 적이 없으면 updatedAt이 null이다. */
export const duesSettingsSchema = z.object({
  /** 월회비(원) */
  monthlyAmountWon: z.number().int().nonnegative(),
  dueDescription: z.string().nullable(),
  bankName: z.string().nullable(),
  accountHolder: z.string().nullable(),
  accountNumber: z.string().nullable(),
  depositorNameRule: z.string().nullable(),
  notice: z.string().nullable(),
  updatedAt: isoDateTimeSchema.nullable(),
});
export type DuesSettings = z.infer<typeof duesSettingsSchema>;

/** 납부율. percent는 0~100 정수(반올림) */
export const duesRateSchema = z.object({
  month: yearMonthSchema,
  memberCount: z.number().int().nonnegative(),
  paidCount: z.number().int().nonnegative(),
  percent: z.number().int().min(0).max(100),
});
export type DuesRate = z.infer<typeof duesRateSchema>;

/** 회비 화면. 다른 회원의 납부 여부는 넣지 않고 본인 것(mine)과 집계(rate)만 내보낸다. */
export const duesViewResponseSchema = z.object({
  /** 이번 달(한국 시각) */
  month: yearMonthSchema,
  settings: duesSettingsSchema,
  /** false면 화면은 계좌 대신 "곧 안내" 문구를 보여 준다. */
  hasAccount: z.boolean(),
  mine: z.object({ paid: z.boolean(), paidAt: isoDateTimeSchema.nullable() }),
  rate: duesRateSchema,
});
export type DuesViewResponse = z.infer<typeof duesViewResponseSchema>;

const accountFields = ['bankName', 'accountHolder', 'accountNumber'] as const;

/**
 * 회비 안내 설정 저장(전체 교체). 빈 문자열로 보낸 선택 항목은 지워진다.
 * 계좌는 은행·예금주·계좌번호를 모두 넣거나 모두 비운다(계좌 개설 전에는 비워 두고 월회비만 저장).
 */
export const updateDuesSettingsRequestSchema = z
  .object({
    monthlyAmountWon: z
      .number({ error: BYLAWS_DUES_MESSAGES.monthlyAmount })
      .int({ error: BYLAWS_DUES_MESSAGES.monthlyAmount })
      .nonnegative({ error: BYLAWS_DUES_MESSAGES.monthlyAmount })
      .max(MONTHLY_DUES_MAX_WON, { error: BYLAWS_DUES_MESSAGES.monthlyAmountTooLarge(MONTHLY_DUES_MAX_WON) }),
    dueDescription: optionalText(30),
    bankName: optionalText(20),
    accountHolder: optionalText(30),
    accountNumber: optionalText(40),
    depositorNameRule: optionalText(60),
    notice: optionalText(300),
  })
  .superRefine((value, ctx) => {
    const filled = accountFields.filter((key) => value[key] !== undefined);
    if (filled.length === 0 || filled.length === accountFields.length) return;
    for (const key of accountFields) {
      if (value[key] === undefined) {
        ctx.addIssue({ code: 'custom', path: [key], message: BYLAWS_DUES_MESSAGES.accountIncomplete });
      }
    }
  });
export type UpdateDuesSettingsRequest = z.input<typeof updateDuesSettingsRequestSchema>;

export const updateDuesSettingsResponseSchema = z.object({
  settings: duesSettingsSchema,
  hasAccount: z.boolean(),
});
export type UpdateDuesSettingsResponse = z.infer<typeof updateDuesSettingsResponseSchema>;

/** 관리 화면 납부 체크 목록 조회. month를 생략하면 이번 달 */
export const duesPaymentListQuerySchema = z.object({
  month: yearMonthSchema.optional(),
});
export type DuesPaymentListQuery = z.infer<typeof duesPaymentListQuerySchema>;

/** 납부 체크 목록의 한 줄(승인 동문). 연락처는 넣지 않는다. */
export const duesPaymentRowSchema = z.object({
  memberId: idSchema,
  name: z.string(),
  company: z.string().nullable(),
  cohortLabel: z.string(),
  paid: z.boolean(),
  paidAt: isoDateTimeSchema.nullable(),
});
export type DuesPaymentRow = z.infer<typeof duesPaymentRowSchema>;

export const duesPaymentListResponseSchema = z.object({
  month: yearMonthSchema,
  members: z.array(duesPaymentRowSchema),
  rate: duesRateSchema,
});
export type DuesPaymentListResponse = z.infer<typeof duesPaymentListResponseSchema>;

/** ':month/:memberId' 경로 변수 */
export const duesPaymentParamsSchema = z.object({
  month: yearMonthSchema,
  memberId: idSchema,
});
export type DuesPaymentParams = z.infer<typeof duesPaymentParamsSchema>;

/** 납부 표시(true)와 해제(false) */
export const setDuesPaymentRequestSchema = z.object({
  paid: z.boolean({ error: BYLAWS_DUES_MESSAGES.paid }),
});
export type SetDuesPaymentRequest = z.infer<typeof setDuesPaymentRequestSchema>;

export const setDuesPaymentResponseSchema = z.object({
  month: yearMonthSchema,
  memberId: idSchema,
  paid: z.boolean(),
  paidAt: isoDateTimeSchema.nullable(),
});
export type SetDuesPaymentResponse = z.infer<typeof setDuesPaymentResponseSchema>;

// ---------------------------------------------------------------- 기수 관리

export const COHORT_LABEL_MAX_LENGTH = 30;

const cohortLabelSchema = z
  .string({ error: BYLAWS_DUES_MESSAGES.cohortLabel })
  .trim()
  .min(1, { error: BYLAWS_DUES_MESSAGES.cohortLabel })
  .max(COHORT_LABEL_MAX_LENGTH, { error: MESSAGES.tooLong(COHORT_LABEL_MAX_LENGTH) });

/** 관리 화면의 기수 한 줄. memberCount는 상태와 관계없이 그 기수를 쓰는 회원 수(1 이상이면 삭제 불가), approvedCount는 승인 동문 수 */
export const adminCohortSchema = z.object({
  id: idSchema,
  label: z.string(),
  sortOrder: z.number().int(),
  memberCount: z.number().int().nonnegative(),
  approvedCount: z.number().int().nonnegative(),
});
export type AdminCohort = z.infer<typeof adminCohortSchema>;

export const adminCohortListResponseSchema = z.array(adminCohortSchema);
export type AdminCohortListResponse = z.infer<typeof adminCohortListResponseSchema>;

/** 기수 추가와 이름 변경 */
export const cohortLabelRequestSchema = z.object({ label: cohortLabelSchema });
export type CohortLabelRequest = z.input<typeof cohortLabelRequestSchema>;

/** 새 순서의 기수 ID 전체 */
export const reorderCohortsRequestSchema = z.object({
  cohortIds: z
    .array(idSchema, { error: BYLAWS_DUES_MESSAGES.cohortOrder })
    .min(1, { error: BYLAWS_DUES_MESSAGES.cohortOrder })
    .max(200, { error: BYLAWS_DUES_MESSAGES.cohortOrder }),
});
export type ReorderCohortsRequest = z.infer<typeof reorderCohortsRequestSchema>;

/** ':cohortId' 경로 변수 */
export const cohortIdParamsSchema = z.object({ cohortId: idSchema });
export type CohortIdParams = z.infer<typeof cohortIdParamsSchema>;
