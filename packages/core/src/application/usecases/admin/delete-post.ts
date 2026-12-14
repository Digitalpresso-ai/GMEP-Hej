import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { storedPathsOf } from '../photos/photo-output';
import { findAdminPost, type AdminPost, type AdminPostTarget } from './admin-post';

export const deletePostAction = 'admin.deletePost' as const;

export type DeletePostDeps = Pick<UseCaseDependencies, 'news' | 'coups' | 'photos' | 'storage'>;

export type DeletePostInput = AdminPostTarget;

/** 게시물에 연결된 저장소 파일 경로: 활동사진의 원본·작은 사진, Co-up 성과 사진 */
export function storedPathsOfAdminPost(target: AdminPost): string[] {
  if (target.kind === 'photo') return storedPathsOf(target.post);
  if (target.kind === 'coup' && target.post.kind === 'achievement' && target.post.photoPath !== null) {
    return [target.post.photoPath];
  }
  return [];
}

/**
 * 숨김 게시물도 지운다. DB 행을 먼저 지우고 저장소 파일을 지운다.
 * 행을 지운 뒤에는 어느 행도 그 경로를 가리키지 않아 화면에 보이지 않으므로, 파일 삭제 실패는 삭제 실패로 알리지 않는다.
 */
export function createDeletePost(deps: DeletePostDeps): UseCase<DeletePostInput, void> {
  return {
    action: deletePostAction,
    async execute(viewer, input) {
      authorize(viewer, deletePostAction);
      const found = await findAdminPost(deps, input);
      if (found.kind === 'news') await deps.news.delete(found.post.id);
      else if (found.kind === 'coup') await deps.coups.delete(found.post.id);
      else await deps.photos.delete(found.post.id);

      const paths = storedPathsOfAdminPost(found);
      if (paths.length > 0) await deps.storage.delete(paths).catch(() => undefined);
    },
  };
}
