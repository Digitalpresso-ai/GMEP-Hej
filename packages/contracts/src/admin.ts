import { z } from 'zod';
import { emailSchema, idSchema, isoDateTimeSchema, memberStatusSchema } from './common';

/** 가입 신청 목록 항목. 관리자가 가입 이메일로 본인 여부를 확인한다. */
export const applicationItemSchema = z.object({
  id: idSchema,
  name: z.string(),
  cohortId: idSchema,
  cohortLabel: z.string(),
  company: z.string().nullable(),
  title: z.string().nullable(),
  email: emailSchema,
  status: memberStatusSchema,
  createdAt: isoDateTimeSchema,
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
