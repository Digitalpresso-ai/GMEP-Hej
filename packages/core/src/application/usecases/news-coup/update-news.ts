import { updateNewsPost, type NewsContentFields } from '../../../domain/news-coup/news';
import { visiblePostsOnly } from '../../../domain/post';
import type { UseCase, UseCaseDependencies } from '../types';
import { authorizeOwnedPost } from './authorize-owned-post';
import { assertNewsContent, toNewsItemOutput, type NewsItemOutput } from './news-output';
import { loadMembersById } from './post-people';

export const updateNewsAction = 'news.update' as const;

export type UpdateNewsDeps = Pick<UseCaseDependencies, 'news' | 'members'>;

/** 전체 교체. 생략한 선택 항목은 값 없음으로 저장한다. */
export interface UpdateNewsInput extends NewsContentFields {
  readonly newsId: string;
}

export type UpdateNewsOutput = NewsItemOutput;

export const newsNotFoundMessage = '소식을 찾을 수 없습니다.';

/** 작성자 본인 또는 관리자만 고친다. 숨김 처리된 소식은 찾을 수 없는 것으로 본다. */
export function createUpdateNews(deps: UpdateNewsDeps): UseCase<UpdateNewsInput, UpdateNewsOutput> {
  return {
    action: updateNewsAction,
    async execute(viewer, input) {
      const post = await authorizeOwnedPost(
        viewer,
        updateNewsAction,
        input.newsId,
        (id) => deps.news.findById(id, visiblePostsOnly),
        newsNotFoundMessage,
      );
      assertNewsContent(input);
      const updated = updateNewsPost(post, input);
      await deps.news.save(updated);
      const members = await loadMembersById(deps.members, [updated.authorId]);
      return toNewsItemOutput(updated, members, viewer);
    },
  };
}
