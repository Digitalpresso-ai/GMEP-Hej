import {
  isPathSegment,
  postImageContentTypes,
  type PostImageContentType,
} from '../image-content-type';

// 활동사진 경로 규칙: activity-photos/{올린 회원 ID}/{파일 ID}/{original|thumbnail}.{확장자}
// 프로필 사진은 members/로 시작하므로 같은 버킷(member-photos)에 있어도 경로가 겹치지 않는다.
// 원본과 목록용 작은 사진은 같은 파일 ID 폴더에 둔다. 파일 ID는 업로드마다 새로 받는다.
// 올린 회원 ID를 경로에 넣어, 클라이언트가 보낸 경로가 그 회원에게 발급한 경로인지 서버가 확인한다.

export const activityPhotoFolder = 'activity-photos';

export type ActivityPhotoVariant = 'original' | 'thumbnail';

export interface ActivityPhotoPathParts {
  readonly memberId: string;
  readonly fileId: string;
  readonly variant: ActivityPhotoVariant;
}

export function activityPhotoPath(
  parts: ActivityPhotoPathParts & { readonly contentType: PostImageContentType },
): string {
  if (!isPathSegment(parts.memberId) || !isPathSegment(parts.fileId)) {
    throw new RangeError('경로에 쓸 수 없는 ID입니다.');
  }
  return `${activityPhotoFolder}/${parts.memberId}/${parts.fileId}/${parts.variant}.${postImageContentTypes[parts.contentType]}`;
}

const activityPhotoPattern =
  /^activity-photos\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)\/(original|thumbnail)\.(jpg|png|webp)$/;

/** 규칙에 맞는 경로면 조각, 아니면 null */
export function parseActivityPhotoPath(path: string): ActivityPhotoPathParts | null {
  const match = activityPhotoPattern.exec(path);
  if (!match) return null;
  return { memberId: match[1]!, fileId: match[2]!, variant: match[3] as ActivityPhotoVariant };
}

/** 이 회원에게 발급한 규칙의 경로이고 variant가 맞는지 */
export function isOwnActivityPhotoPath(memberId: string, path: string, variant: ActivityPhotoVariant): boolean {
  const parts = parseActivityPhotoPath(path);
  return parts !== null && parts.memberId === memberId && parts.variant === variant;
}

/**
 * 저장할 원본·작은 사진 경로 한 쌍을 확인한다. 둘 다 이 회원의 경로이고 같은 파일 ID여야 한다.
 * 작은 사진은 없어도 된다(null).
 */
export function isOwnActivityPhotoPair(memberId: string, path: string, thumbnailPath: string | null): boolean {
  if (!isOwnActivityPhotoPath(memberId, path, 'original')) return false;
  if (thumbnailPath === null) return true;
  if (!isOwnActivityPhotoPath(memberId, thumbnailPath, 'thumbnail')) return false;
  return parseActivityPhotoPath(path)!.fileId === parseActivityPhotoPath(thumbnailPath)!.fileId;
}
