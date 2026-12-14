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

// 사용자에게 그대로 보여 주는 입력 오류 문구. API의 fields와 화면의 입력 칸 오류가 이 문구를 쓴다.
export const MESSAGES = {
  required: '값을 입력해 주세요.',
  email: '이메일 형식을 확인해 주세요.',
  password: '비밀번호는 8자 이상 72자 이하로 입력해 주세요.',
  httpsUrl: 'https:// 로 시작하는 주소만 입력할 수 있습니다.',
  url: '주소 형식을 확인해 주세요.',
  tooLong: (max: number) => `${max}자 이하로 입력해 주세요.`,
  tooShort: (min: number) => (min <= 1 ? '값을 입력해 주세요.' : `${min}자 이상 입력해 주세요.`),
  consent: '개인정보 수집·이용에 동의해 주세요.',
  invalid: '입력값을 확인해 주세요.',
} as const;

export const emailSchema = z
  .string({ error: MESSAGES.email })
  .trim()
  .toLowerCase()
  .max(254, { error: MESSAGES.email })
  .pipe(z.email({ error: MESSAGES.email }));
export type Email = z.infer<typeof emailSchema>;

// bcrypt 계열 해시의 입력 한도(72바이트)에 맞춘 상한이다.
export const passwordSchema = z
  .string({ error: MESSAGES.password })
  .min(8, { error: MESSAGES.password })
  .max(72, { error: MESSAGES.password });

// 시안의 규칙: https:// 로 시작하는 주소만 허용한다.
export const httpsUrlSchema = z
  .string({ error: MESSAGES.httpsUrl })
  .trim()
  .max(500, { error: MESSAGES.tooLong(500) })
  .refine((v) => /^https:\/\//i.test(v), { error: MESSAGES.httpsUrl })
  .pipe(z.url({ error: MESSAGES.url }));

export const boundedString = (min: number, max: number) =>
  z
    .string({ error: MESSAGES.required })
    .trim()
    .min(min, { error: MESSAGES.tooShort(min) })
    .max(max, { error: MESSAGES.tooLong(max) });

const emptyToUndefined = (v: string): string | undefined => (v === '' ? undefined : v);

/** 선택 입력 문자열: 앞뒤 공백을 제거하고 빈 문자열은 값 없음(undefined)으로 처리한다. */
export const optionalText = (max: number) =>
  z
    .string({ error: MESSAGES.invalid })
    .trim()
    .max(max, { error: MESSAGES.tooLong(max) })
    .transform(emptyToUndefined)
    .optional();

/** 선택 입력 https 주소: 빈 문자열은 값 없음으로 처리한다. */
export const optionalHttpsUrl = z
  .string({ error: MESSAGES.httpsUrl })
  .trim()
  .transform(emptyToUndefined)
  .pipe(httpsUrlSchema.optional())
  .optional();

export const isoDateTimeSchema = z.iso.datetime({ offset: true });
export const idSchema = z.string({ error: MESSAGES.required }).min(1, { error: MESSAGES.required });

/** 값이 있는지만 보는 문자열(로그인 비밀번호, 토큰 등). */
export const requiredString = (max: number) =>
  z
    .string({ error: MESSAGES.required })
    .min(1, { error: MESSAGES.required })
    .max(max, { error: MESSAGES.tooLong(max) });
