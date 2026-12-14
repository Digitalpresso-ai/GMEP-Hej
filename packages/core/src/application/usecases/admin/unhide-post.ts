import { authorize } from '../../../domain/policy';
import { unhidePost } from '../../../domain/post';
import type { UseCase, UseCaseDependencies } from '../types';
import {
  findAdminPost,
  saveAdminPost,
  type AdminPost,
  type AdminPostTarget,
  type AdminPostVisibilityOutput,
} from './admin-post';

export const unhidePostAction = 'admin.unhidePost' as const;

export type UnhidePostDeps = Pick<UseCaseDependencies, 'news' | 'coups' | 'photos'>;

export type UnhidePostInput = AdminPostTarget;

/** 숨기지 않은 게시물도 성공으로 처리한다. */
export function createUnhidePost(deps: UnhidePostDeps): UseCase<UnhidePostInput, AdminPostVisibilityOutput> {
  return {
    action: unhidePostAction,
    async execute(viewer, input) {
      authorize(viewer, unhidePostAction);
      const found = await findAdminPost(deps, input);
      const shown = { kind: found.kind, post: unhidePost(found.post) } as AdminPost;
      await saveAdminPost(deps, shown);
      return { kind: shown.kind, postId: shown.post.id, hiddenAt: shown.post.hiddenAt };
    },
  };
}
