import { z } from 'zod';
import {
  emailSchema,
  idSchema,
  MESSAGES,
  memberStatusSchema,
  passwordSchema,
  requiredString,
  roleSchema,
} from './common';
import { memberProfileInputShape } from './members';

export const signupRequestSchema = z.object({
  ...memberProfileInputShape,
  email: emailSchema,
  password: passwordSchema,
  // 개인정보 수집·이용 동의. true만 허용한다.
  consent: z.literal(true, { error: MESSAGES.consent }),
});
export type SignupRequest = z.infer<typeof signupRequestSchema>;

export const loginRequestSchema = z.object({
  email: emailSchema,
  // 로그인에서는 형식 대신 값이 있는지만 확인한다.
  password: requiredString(72),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const passwordResetMailRequestSchema = z.object({ email: emailSchema });
export type PasswordResetMailRequest = z.infer<typeof passwordResetMailRequestSchema>;

/** 재설정 메일 링크의 토큰으로 새 비밀번호를 설정한다. */
export const passwordResetRequestSchema = z.object({
  token: requiredString(2000),
  newPassword: passwordSchema,
});
export type PasswordResetRequest = z.infer<typeof passwordResetRequestSchema>;

export const changePasswordRequestSchema = z.object({
  currentPassword: requiredString(72),
  newPassword: passwordSchema,
});
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;

/** 본인 탈퇴. 본인 확인을 위해 현재 비밀번호를 받는다. */
export const withdrawRequestSchema = z.object({
  currentPassword: requiredString(72),
});
export type WithdrawRequest = z.infer<typeof withdrawRequestSchema>;

/** 가입 직후 응답. 이후 상태는 /me로 조회한다. */
export const signupResponseSchema = z.object({
  memberId: idSchema,
  status: memberStatusSchema,
});
export type SignupResponse = z.infer<typeof signupResponseSchema>;

/** /me 응답. 비로그인은 role 'anon'만 가진다. */
export const meResponseSchema = z.object({
  role: roleSchema,
  memberId: idSchema.optional(),
  status: memberStatusSchema.optional(),
  name: z.string().optional(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

/** 로그인 응답. 세션은 쿠키로만 주고 본문에는 /me와 같은 모양을 담는다. */
export const loginResponseSchema = meResponseSchema;
export type LoginResponse = z.infer<typeof loginResponseSchema>;
