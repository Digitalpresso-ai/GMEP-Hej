// 프로필 사진 저장 경로 규칙: members/{회원 ID}/profile-{파일 ID}.{확장자}
// 업로드마다 파일 ID를 새로 붙여, 사진을 바꾸면 이전 조회 주소의 브라우저 캐시가 쓰이지 않게 한다.

export const profilePhotoContentTypes = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

export type ProfilePhotoContentType = keyof typeof profilePhotoContentTypes;

export function isProfilePhotoContentType(value: string): value is ProfilePhotoContentType {
  return Object.hasOwn(profilePhotoContentTypes, value);
}

export function profilePhotoPath(memberId: string, fileId: string, contentType: ProfilePhotoContentType): string {
  return `members/${memberId}/profile-${fileId}.${profilePhotoContentTypes[contentType]}`;
}

const fileNamePattern = /^[A-Za-z0-9_-]+\.(jpg|png|webp)$/;

/** 이 회원의 규칙으로 만든 경로인지. 다른 회원 폴더나 상위 폴더를 가리키는 경로는 거부한다. */
export function isOwnProfilePhotoPath(memberId: string, path: string): boolean {
  const prefix = `members/${memberId}/profile-`;
  return path.startsWith(prefix) && fileNamePattern.test(path.slice(prefix.length));
}
