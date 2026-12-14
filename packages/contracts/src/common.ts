import { z } from 'zod';

export const MEMBER_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const ROLES = ['anon', 'pending', 'approved', 'admin'] as const;
export const ERROR_CODES = [
  'unauthenticated',
  'forbidden',
  'not_found',
  'validation',
  'conflict',
  'internal',
] as const;

export const memberStatusSchema = z.enum(MEMBER_STATUSES);
export type MemberStatus = z.infer<typeof memberStatusSchema>;

export const roleSchema = z.enum(ROLES);
export type Role = z.infer<typeof roleSchema>;

export const errorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

// fields: 검증 오류일 때만 쓰는 필드 이름 -> 오류 문구
export const errorBodySchema = z.object({
  code: errorCodeSchema,
  message: z.string(),
  fields: z.record(z.string(), z.string()).optional(),
});
export type ErrorBody = z.infer<typeof errorBodySchema>;

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
export type Email = z.infer<typeof emailSchema>;

// bcrypt 계열 해시의 입력 한도(72바이트)에 맞춘 상한이다.
export const passwordSchema = z.string().min(8).max(72);

// 시안의 규칙: https:// 로 시작하는 주소만 허용한다.
export const httpsUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((v) => /^https:\/\//i.test(v), { message: 'https:// 로 시작하는 주소만 입력할 수 있습니다.' })
  .pipe(z.url());

export const boundedString = (min: number, max: number) => z.string().trim().min(min).max(max);

const emptyToUndefined = (v: string): string | undefined => (v === '' ? undefined : v);

/** 선택 입력 문자열: 앞뒤 공백을 제거하고 빈 문자열은 값 없음(undefined)으로 처리한다. */
export const optionalText = (max: number) =>
  z.string().trim().max(max).transform(emptyToUndefined).optional();

/** 선택 입력 https 주소: 빈 문자열은 값 없음으로 처리한다. */
export const optionalHttpsUrl = z
  .string()
  .trim()
  .transform(emptyToUndefined)
  .pipe(httpsUrlSchema.optional())
  .optional();

export const isoDateTimeSchema = z.iso.datetime({ offset: true });
export const idSchema = z.string().min(1);
