import { z } from 'zod';
import { emailSchema, idSchema, isoDateTimeSchema, memberStatusSchema } from './common';

/**
 * 관리 화면 목록 항목(승인 대기·반려 신청과 승인 동문). 관리자가 가입 이메일로 본인 여부를 확인한다.
 * isAdmin으로 관리자 지정·해제 버튼을 고르고, approvedAt은 승인된 회원에만 있다.
 */
export const applicationItemSchema = z.object({
  id: idSchema,
  name: z.string(),
  cohortId: idSchema,
  cohortLabel: z.string(),
  company: z.string().nullable(),
  title: z.string().nullable(),
  email: emailSchema,
  status: memberStatusSchema,
  isAdmin: z.boolean(),
  createdAt: isoDateTimeSchema,
  approvedAt: isoDateTimeSchema.nullable(),
});
export type ApplicationItem = z.infer<typeof applicationItemSchema>;

export const applicationListResponseSchema = z.array(applicationItemSchema);
export type ApplicationListResponse = z.infer<typeof applicationListResponseSchema>;

/** 관리 탭 배지용 */
export const pendingCountResponseSchema = z.object({
  pendingCount: z.number().int().nonnegative(),
});
export type PendingCountResponse = z.infer<typeof pendingCountResponseSchema>;

// 승인·반려·승인 취소·관리자 지정·해제는 대상 ID를 경로 변수로 받아 요청 본문이 없다.

/** 승인 결과. 메일 발송이 실패해도 승인은 유지된다. */
export const approveMemberResponseSchema = z.object({
  memberId: idSchema,
  status: memberStatusSchema,
  approvedAt: isoDateTimeSchema,
  mailSent: z.boolean(),
});
export type ApproveMemberResponse = z.infer<typeof approveMemberResponseSchema>;

/** 반려·승인 취소 결과 */
export const memberStatusChangeResponseSchema = z.object({
  memberId: idSchema,
  status: memberStatusSchema,
});
export type MemberStatusChangeResponse = z.infer<typeof memberStatusChangeResponseSchema>;

/** 관리자 지정·해제 결과 */
export const adminFlagChangeResponseSchema = z.object({
  memberId: idSchema,
  isAdmin: z.boolean(),
});
export type AdminFlagChangeResponse = z.infer<typeof adminFlagChangeResponseSchema>;

// 게시물 관리. 대상은 경로 변수(종류, 게시물 ID)로 받고 요청 본문이 없다. Co-up은 기회와 성과를 'coup' 하나로 다룬다.

export const ADMIN_POST_KINDS = ['news', 'coup', 'photo'] as const;

export const adminPostKindSchema = z.enum(ADMIN_POST_KINDS, { error: '게시물 종류를 확인해 주세요.' });
export type AdminPostKind = z.infer<typeof adminPostKindSchema>;

/** ':kind/:postId' 경로 변수 */
export const adminPostParamsSchema = z.object({
  kind: adminPostKindSchema,
  postId: idSchema,
});
export type AdminPostParams = z.infer<typeof adminPostParamsSchema>;

/** 관리 화면 게시물 목록의 한 줄. 본문·연락처·저장소 경로는 넣지 않는다. */
export const adminPostItemSchema = z.object({
  kind: adminPostKindSchema,
  id: idSchema,
  /** 언론보도·투자유치·함께할 기회·함께 해낸 성과·활동사진 */
  typeLabel: z.string(),
  /** 소식·Co-up은 제목, 활동사진은 행사명 */
  title: z.string(),
  /** 작성자가 탈퇴했으면 null. 화면은 "탈퇴한 동문"으로 표시한다. */
  authorName: z.string().nullable(),
  createdAt: isoDateTimeSchema,
  /** 숨기지 않았으면 null */
  hiddenAt: isoDateTimeSchema.nullable(),
});
export type AdminPostItem = z.infer<typeof adminPostItemSchema>;

/** 숨김 게시물을 포함한 소식·Co-up·활동사진. 늦게 등록한 순 */
export const adminPostListResponseSchema = z.array(adminPostItemSchema);
export type AdminPostListResponse = z.infer<typeof adminPostListResponseSchema>;

/** 숨김·숨김 해제 결과 */
export const adminPostVisibilityResponseSchema = z.object({
  kind: adminPostKindSchema,
  postId: idSchema,
  hiddenAt: isoDateTimeSchema.nullable(),
});
export type AdminPostVisibilityResponse = z.infer<typeof adminPostVisibilityResponseSchema>;
