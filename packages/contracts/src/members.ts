import { z } from 'zod';
import {
  boundedString,
  idSchema,
  isoDateTimeSchema,
  memberStatusSchema,
  optionalHttpsUrl,
  optionalText,
  emailSchema,
  MESSAGES,
} from './common';

/**
 * 가입 요청과 내 신청서 수정 요청이 공유하는 입력 필드.
 * 선택 필드는 공백 제거 후 빈 문자열이면 값 없음(undefined)이 된다.
 */
export const memberProfileInputShape = {
  name: boundedString(1, 50),
  cohortId: z.string({ error: '기수를 선택해 주세요.' }).min(1, { error: '기수를 선택해 주세요.' }),
  company: optionalText(100),
  title: optionalText(100),
  field: optionalText(100),
  city: optionalText(100),
  phone: optionalText(30),
  link: optionalHttpsUrl,
  bio: optionalText(200),
  promo: optionalText(2000),
  offer: optionalText(1000),
};

// 응답에서 값이 없는 선택 필드는 null로 내보낸다.
const nullableText = z.string().nullable();

/** 명부 카드. 연락처(email, phone, link)를 넣지 않는다. */
export const memberCardSchema = z.object({
  id: idSchema,
  name: z.string(),
  cohortId: idSchema,
  cohortLabel: z.string(),
  company: nullableText,
  title: nullableText,
  field: nullableText,
  city: nullableText,
  offer: nullableText,
  photoUrl: z.string().nullable(),
});
export type MemberCard = z.infer<typeof memberCardSchema>;

export const memberListResponseSchema = z.array(memberCardSchema);
export type MemberListResponse = z.infer<typeof memberListResponseSchema>;

/** 프로필 상세. 승인 동문과 관리자에게만 내보낸다. */
export const memberProfileSchema = memberCardSchema.extend({
  email: emailSchema,
  phone: nullableText,
  link: nullableText,
  bio: nullableText,
  promo: nullableText,
});
export type MemberProfile = z.infer<typeof memberProfileSchema>;

/** 내 신청서: 본인 레코드 */
export const myApplicationResponseSchema = memberProfileSchema.extend({
  status: memberStatusSchema,
  isAdmin: z.boolean(),
  createdAt: isoDateTimeSchema,
  approvedAt: isoDateTimeSchema.nullable(),
});
export type MyApplicationResponse = z.infer<typeof myApplicationResponseSchema>;

/**
 * 내 신청서 수정 요청. 전체 교체 의미라서 생략하거나 빈 문자열로 보낸 선택 필드는
 * 값 없음으로 저장된다.
 */
export const updateMyApplicationRequestSchema = z.object(memberProfileInputShape);
export type UpdateMyApplicationRequest = z.infer<typeof updateMyApplicationRequestSchema>;

/** 프로필 사진으로 올릴 수 있는 형식. 서버의 저장 경로 확장자와 맞춘다. */
export const PHOTO_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** 사진 업로드 주소 요청. 파일은 받은 주소로 브라우저가 저장소에 직접 올린다. */
export const photoUploadRequestSchema = z.object({
  contentType: z.enum(PHOTO_CONTENT_TYPES, { error: 'JPG, PNG, WebP 사진만 올릴 수 있습니다.' }),
});
export type PhotoUploadRequest = z.infer<typeof photoUploadRequestSchema>;

/** 서명된 업로드 주소. path는 업로드 후 사진 지정 요청에 그대로 보낸다. */
export const photoUploadResponseSchema = z.object({
  path: z.string().min(1),
  url: z.string().min(1),
});
export type PhotoUploadResponse = z.infer<typeof photoUploadResponseSchema>;

/** 내 프로필 사진 지정. null이면 사진을 지운다. */
export const setPhotoRequestSchema = z.object({
  path: z.string({ error: MESSAGES.invalid }).min(1, { error: MESSAGES.invalid }).max(300).nullable(),
});
export type SetPhotoRequest = z.infer<typeof setPhotoRequestSchema>;

export const setPhotoResponseSchema = z.object({ photoUrl: z.string().nullable() });
export type SetPhotoResponse = z.infer<typeof setPhotoResponseSchema>;
