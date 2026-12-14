import { authorize } from '../../../domain/policy';
import { hidePost } from '../../../domain/post';
import type { UseCase, UseCaseDependencies } from '../types';
import {
  findAdminPost,
  saveAdminPost,
  type AdminPost,
  type AdminPostTarget,
  type AdminPostVisibilityOutput,
} from './admin-post';

export const hidePostAction = 'admin.hidePost' as const;

export type HidePostDeps = Pick<UseCaseDependencies, 'news' | 'coups' | 'photos' | 'clock'>;

export type HidePostInput = AdminPostTarget;

/** 숨긴 게시물은 일반 목록·홈 요약에서 빠진다(저장소가 뺀다). 이미 숨긴 게시물은 처음 숨긴 시각을 유지한다. */
export function createHidePost(deps: HidePostDeps): UseCase<HidePostInput, AdminPostVisibilityOutput> {
  return {
    action: hidePostAction,
    async execute(viewer, input) {
      authorize(viewer, hidePostAction);
      const found = await findAdminPost(deps, input);
      const hidden = { kind: found.kind, post: hidePost(found.post, deps.clock.now()) } as AdminPost;
      await saveAdminPost(deps, hidden);
      return { kind: hidden.kind, postId: hidden.post.id, hiddenAt: hidden.post.hiddenAt };
    },
  };
}
