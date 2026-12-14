import { NotFound } from '../../../domain/errors';
import type { CoupPost } from '../../../domain/news-coup/coup';
import type { NewsPost } from '../../../domain/news-coup/news';
import type { ActivityPhoto } from '../../../domain/photos/activity-photo';
import { includingHiddenPosts } from '../../../domain/post';
import type { UseCaseDependencies } from '../types';

// 관리자 게시물 관리(목록·숨김·숨김 해제·삭제)가 함께 쓰는 대상 지정과 조회.

/** 관리 대상 게시물의 종류. Co-up은 기회와 성과가 같은 저장소라 하나로 다룬다. */
export type AdminPostKind = 'news' | 'coup' | 'photo';

export const adminPostKinds: readonly AdminPostKind[] = ['news', 'coup', 'photo'];

export interface AdminPostTarget {
  readonly kind: AdminPostKind;
  readonly postId: string;
}

export type AdminPost =
  | { readonly kind: 'news'; readonly post: NewsPost }
  | { readonly kind: 'coup'; readonly post: CoupPost }
  | { readonly kind: 'photo'; readonly post: ActivityPhoto };

export type AdminPostDeps = Pick<UseCaseDependencies, 'news' | 'coups' | 'photos'>;

export const adminPostNotFoundMessage = '게시물을 찾을 수 없습니다.';

/** 숨김 게시물도 찾는다. 종류가 목록에 없거나 대상이 없으면 NotFound. */
export async function findAdminPost(deps: AdminPostDeps, target: AdminPostTarget): Promise<AdminPost> {
  const found = await findByKind(deps, target);
  if (found === null) throw new NotFound(adminPostNotFoundMessage);
  return found;
}

async function findByKind(deps: AdminPostDeps, { kind, postId }: AdminPostTarget): Promise<AdminPost | null> {
  if (typeof postId !== 'string' || postId === '') return null;
  switch (kind) {
    case 'news': {
      const post = await deps.news.findById(postId, includingHiddenPosts);
      return post && { kind, post };
    }
    case 'coup': {
      const post = await deps.coups.findById(postId, includingHiddenPosts);
      return post && { kind, post };
    }
    case 'photo': {
      const post = await deps.photos.findById(postId, includingHiddenPosts);
      return post && { kind, post };
    }
    default:
      return null;
  }
}

export async function saveAdminPost(deps: AdminPostDeps, target: AdminPost): Promise<void> {
  switch (target.kind) {
    case 'news':
      return deps.news.save(target.post);
    case 'coup':
      return deps.coups.save(target.post);
    case 'photo':
      return deps.photos.save(target.post);
  }
}

/** 숨김·숨김 해제 결과 */
export interface AdminPostVisibilityOutput {
  readonly kind: AdminPostKind;
  readonly postId: string;
  readonly hiddenAt: Date | null;
}
