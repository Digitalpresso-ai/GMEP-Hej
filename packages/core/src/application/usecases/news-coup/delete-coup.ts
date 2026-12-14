import { visiblePostsOnly } from '../../../domain/post';
import type { UseCase, UseCaseDependencies } from '../types';
import { authorizeOwnedPost } from './authorize-owned-post';
import { coupNotFoundMessage } from './update-coup';

export const deleteCoupAction = 'coup.delete' as const;

export type DeleteCoupDeps = Pick<UseCaseDependencies, 'coups' | 'storage'>;

export interface DeleteCoupInput {
  readonly coupId: string;
}

/**
 * 작성자 본인 또는 관리자만 삭제한다. 관심 표시와 함께한 동문 연결은 저장소가 함께 지운다.
 * 성과 사진 파일은 글을 지운 뒤 삭제한다.
 */
export function createDeleteCoup(deps: DeleteCoupDeps): UseCase<DeleteCoupInput, void> {
  return {
    action: deleteCoupAction,
    async execute(viewer, input) {
      const post = await authorizeOwnedPost(
        viewer,
        deleteCoupAction,
        input.coupId,
        (id) => deps.coups.findById(id, visiblePostsOnly),
        coupNotFoundMessage,
      );
      await deps.coups.delete(post.id);
      if (post.kind === 'achievement' && post.photoPath !== null) await deps.storage.delete([post.photoPath]);
    },
  };
}
