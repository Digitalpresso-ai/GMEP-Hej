import type { OwnedResource } from './policy';

// 소식, Co-up, 활동사진이 함께 쓰는 게시물 규칙.

/**
 * 저장소 조회에서 숨김 게시물을 포함할지. 일반 화면은 false, 관리자 화면은 true를 넘긴다.
 * 기본값을 두지 않아 호출하는 쪽이 매번 정하게 한다.
 */
export interface PostVisibility {
  readonly includeHidden: boolean;
}

export interface ListPostsOptions extends PostVisibility {
  /** 정렬한 뒤 앞에서부터 이 개수만 돌려준다. 생략하면 전부. 1 이상의 정수 */
  readonly limit?: number;
}

export const visiblePostsOnly: PostVisibility = Object.freeze({ includeHidden: false });
export const includingHiddenPosts: PostVisibility = Object.freeze({ includeHidden: true });

export interface AuthoredPost {
  readonly id: string;
  /** 작성자 회원 ID. 작성자가 탈퇴하면 DB 외래키 규칙으로 null이 된다. */
  authorId: string | null;
  /** 관리자가 숨긴 시각. 숨기지 않았으면 null */
  hiddenAt: Date | null;
  createdAt: Date;
}

export function isHiddenPost(post: Pick<AuthoredPost, 'hiddenAt'>): boolean {
  return post.hiddenAt !== null;
}

/** 이미 숨긴 게시물은 처음 숨긴 시각을 유지한다. */
export function hidePost<T extends AuthoredPost>(post: T, at: Date): T {
  if (post.hiddenAt !== null) return { ...post };
  return { ...post, hiddenAt: at };
}

export function unhidePost<T extends AuthoredPost>(post: T): T {
  return { ...post, hiddenAt: null };
}

/** 권한 정책의 소유 조건(수정·삭제는 작성자 본인 또는 관리자)에 넘길 대상 */
export function postOwnership(post: Pick<AuthoredPost, 'authorId'>): OwnedResource {
  return { ownerId: post.authorId };
}

/** 시안의 규칙: 외부 주소는 https:// 로 시작하는 것만 저장한다. */
export function isHttpsUrl(value: string): boolean {
  if (!/^https:\/\//i.test(value)) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/** 정렬 비교에 쓴다. DB 구현은 id를 C 정렬로 비교해 같은 순서를 만든다. */
export function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** limit이 있으면 앞에서부터 자른다. 인메모리 구현과 유스케이스가 쓴다. */
export function applyLimit<T>(items: readonly T[], limit: number | undefined): T[] {
  return limit === undefined ? [...items] : items.slice(0, limit);
}
