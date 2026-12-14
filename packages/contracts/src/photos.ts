import { z } from 'zod';
import { PHOTO_CONTENT_TYPES } from './members';

// 활동사진 영역의 요청·응답 스키마. 사진 형식은 프로필 사진과 같은 PHOTO_CONTENT_TYPES이고
// core의 postImageContentTypes와 같다(apps/api/test/contract-values.test.ts가 확인한다).

export const activityPhotoContentTypeSchema = z.enum(PHOTO_CONTENT_TYPES, {
  error: 'JPG, PNG, WebP 사진만 올릴 수 있습니다.',
});
export type ActivityPhotoContentType = z.infer<typeof activityPhotoContentTypeSchema>;
