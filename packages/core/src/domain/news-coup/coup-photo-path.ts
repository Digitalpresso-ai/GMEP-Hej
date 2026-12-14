import {
  isPathSegment,
  postImageContentTypes,
  type PostImageContentType,
} from '../image-content-type';

// Co-up 성과 대표 사진 경로 규칙: coup-photos/{올린 회원 ID}/{파일 ID}.{확장자}
// 프로필 사진(members/...)·활동사진(activity-photos/...)과 첫 폴더가 달라 경로가 겹치지 않는다.
// 올린 회원 ID를 경로에 넣어, 클라이언트가 보낸 경로가 그 회원에게 발급한 경로인지 서버가 확인한다.

export const coupPhotoFolder = 'coup-photos';

export function coupPhotoPath(memberId: string, fileId: string, contentType: PostImageContentType): string {
  if (!isPathSegment(memberId) || !isPathSegment(fileId)) throw new RangeError('경로에 쓸 수 없는 ID입니다.');
  return `${coupPhotoFolder}/${memberId}/${fileId}.${postImageContentTypes[contentType]}`;
}

const coupPhotoPattern = /^coup-photos\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)\.(jpg|png|webp)$/;

/** 규칙에 맞는 경로면 올린 회원 ID와 파일 ID, 아니면 null */
export function parseCoupPhotoPath(path: string): { memberId: string; fileId: string } | null {
  const match = coupPhotoPattern.exec(path);
  return match ? { memberId: match[1]!, fileId: match[2]! } : null;
}

/** 이 회원에게 발급한 규칙의 경로인지. 다른 회원 폴더나 다른 첫 폴더를 가리키면 false */
export function isOwnCoupPhotoPath(memberId: string, path: string): boolean {
  return parseCoupPhotoPath(path)?.memberId === memberId;
}
