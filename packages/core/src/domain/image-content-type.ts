// 게시물 사진(활동사진, Co-up 성과 사진)으로 받는 형식. 버킷의 allowed_mime_types와 같은 목록이다.

export const postImageContentTypes = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

export type PostImageContentType = keyof typeof postImageContentTypes;

export type PostImageExtension = (typeof postImageContentTypes)[PostImageContentType];

export function isPostImageContentType(value: string): value is PostImageContentType {
  return Object.hasOwn(postImageContentTypes, value);
}

/** 경로 조각에 쓰는 ID. 상위 폴더(..)나 다른 폴더를 가리키지 못하게 영문·숫자·_·-만 허용한다. */
export const pathSegmentPattern = /^[A-Za-z0-9_-]+$/;

export function isPathSegment(value: string): boolean {
  return pathSegmentPattern.test(value);
}
