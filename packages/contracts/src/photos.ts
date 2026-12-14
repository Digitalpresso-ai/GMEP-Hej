import { z } from 'zod';
import { idSchema, isoDateTimeSchema, MESSAGES, optionalText } from './common';
import { PHOTO_CONTENT_TYPES } from './members';

// 활동사진 영역의 요청·응답 스키마. 사진 형식은 프로필 사진과 같은 PHOTO_CONTENT_TYPES이고
// core의 postImageContentTypes와 같다(apps/api/test/contract-values.test.ts가 확인한다).
// 응답에는 저장소 경로를 넣지 않고 서명된 조회 주소만 넣는다. 업로드 주소 응답의 path만 예외로,
// 업로드가 끝난 뒤 등록 요청에 그대로 다시 보낸다.

/** 버킷 제한과 같은 값. 넘으면 저장소가 업로드를 거부하므로 web이 올리기 전에 확인한다. */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
/** 한 번에 고를 수 있는 사진 수(시안 규칙) */
export const PHOTO_MAX_FILES = 30;
/** 원본은 긴 변을 이 크기로 줄이고 JPEG로 바꿔 올린다(시안의 shrink). */
export const PHOTO_LONG_EDGE = 2000;
export const PHOTO_JPEG_QUALITY = 0.86;
/** 목록용 작은 사진의 긴 변 */
export const PHOTO_THUMBNAIL_LONG_EDGE = 480;
export const PHOTO_EVENT_NAME_MAX = 60;
export const PHOTO_CAPTION_MAX = 120;

export const PHOTO_MESSAGES = {
  contentType: 'JPG, PNG, WebP 사진만 올릴 수 있습니다.',
  fileRule: '5MB 이하의 JPEG·PNG·WebP 사진만 올릴 수 있습니다.',
  eventName: '행사·모임 이름을 입력해 주세요.',
  date: '날짜를 선택해 주세요.',
  noFiles: '사진을 한 장 이상 선택해 주세요.',
  path: '사진을 다시 올려 주세요.',
} as const;

export const activityPhotoContentTypeSchema = z.enum(PHOTO_CONTENT_TYPES, { error: PHOTO_MESSAGES.contentType });
export type ActivityPhotoContentType = z.infer<typeof activityPhotoContentTypeSchema>;

/** 'YYYY-MM-DD'. 실제 날짜인지(2월 30일 거부)는 core가 확인한다. */
export const photoDateSchema = z
  .string({ error: PHOTO_MESSAGES.date })
  .regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/, { error: PHOTO_MESSAGES.date });

const eventNameSchema = z
  .string({ error: PHOTO_MESSAGES.eventName })
  .trim()
  .min(1, { error: PHOTO_MESSAGES.eventName })
  .max(PHOTO_EVENT_NAME_MAX, { error: MESSAGES.tooLong(PHOTO_EVENT_NAME_MAX) });

/** 행사명·날짜·설명. 설명은 공백 제거 후 비면 값 없음이다. */
export const photoDetailsShape = {
  eventName: eventNameSchema,
  date: photoDateSchema,
  caption: optionalText(PHOTO_CAPTION_MAX),
};

/** 사진 한 장의 업로드 주소 요청. 원본과 작은 사진의 형식을 함께 보낸다. */
export const photoUploadUrlRequestSchema = z.object({
  contentType: activityPhotoContentTypeSchema,
  thumbnailContentType: activityPhotoContentTypeSchema,
});
export type PhotoUploadUrlRequest = z.infer<typeof photoUploadUrlRequestSchema>;

const signedUploadSchema = z.object({ path: z.string().min(1), url: z.string().min(1) });

/** 원본·작은 사진의 서명된 업로드 주소. 업로드가 끝나면 두 path를 등록 요청에 보낸다. */
export const photoUploadUrlResponseSchema = z.object({
  original: signedUploadSchema,
  thumbnail: signedUploadSchema,
});
export type PhotoUploadUrlResponse = z.infer<typeof photoUploadUrlResponseSchema>;

const uploadedPathSchema = z.string({ error: PHOTO_MESSAGES.path }).min(1, { error: PHOTO_MESSAGES.path }).max(300);

/** 업로드를 마친 사진 한 장 등록. 여러 장은 한 장씩 보낸다. thumbnailPath가 null이면 목록에도 원본을 쓴다. */
export const createPhotoRequestSchema = z.object({
  path: uploadedPathSchema,
  thumbnailPath: uploadedPathSchema.nullable(),
  ...photoDetailsShape,
});
export type CreatePhotoRequest = z.input<typeof createPhotoRequestSchema>;

/** 행사명·날짜·설명 수정. 전체 교체라서 생략한 설명은 지워진다. */
export const updatePhotoRequestSchema = z.object(photoDetailsShape);
export type UpdatePhotoRequest = z.input<typeof updatePhotoRequestSchema>;

export const activityPhotoSchema = z.object({
  id: idSchema,
  eventName: z.string(),
  date: z.string(),
  caption: z.string().nullable(),
  createdAt: isoDateTimeSchema,
  /** 원본 조회 주소. 저장소에 파일이 없으면 null */
  url: z.string().nullable(),
  /** 목록용 작은 사진 주소 */
  thumbnailUrl: z.string().nullable(),
  /** 요청한 회원이 수정·삭제할 수 있는지(올린 사람 본인 또는 관리자). 버튼 표시용이고 판정은 API가 한다. */
  canManage: z.boolean(),
});
export type ActivityPhotoResponse = z.infer<typeof activityPhotoSchema>;

export const photoAlbumSchema = z.object({
  eventName: z.string(),
  /** 앨범 사진 중 가장 늦은 행사 날짜 */
  date: z.string(),
  /** 먼저 올린 순 */
  photos: z.array(activityPhotoSchema),
});
export type PhotoAlbumResponse = z.infer<typeof photoAlbumSchema>;

/** 앨범 목록. 최신 앨범부터 */
export const photoAlbumListResponseSchema = z.array(photoAlbumSchema);
export type PhotoAlbumListResponse = z.infer<typeof photoAlbumListResponseSchema>;
