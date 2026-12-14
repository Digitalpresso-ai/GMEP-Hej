import { visiblePostsOnly } from '../../../domain/post';
import type { UseCase, UseCaseDependencies } from '../types';
import { authorizeOwnedPost } from './authorize-owned-post';
import { newsNotFoundMessage } from './update-news';

export const deleteNewsAction = 'news.delete' as const;

export type DeleteNewsDeps = Pick<UseCaseDependencies, 'news'>;

export interface DeleteNewsInput {
  readonly newsId: string;
}

/** 작성자 본인 또는 관리자만 삭제한다. 숨김 처리된 소식의 삭제는 관리자 게시물 관리 기능이 맡는다. */
export function createDeleteNews(deps: DeleteNewsDeps): UseCase<DeleteNewsInput, void> {
  return {
    action: deleteNewsAction,
    async execute(viewer, input) {
      const post = await authorizeOwnedPost(
        viewer,
        deleteNewsAction,
        input.newsId,
        (id) => deps.news.findById(id, visiblePostsOnly),
        newsNotFoundMessage,
      );
      await deps.news.delete(post.id);
    },
  };
}
