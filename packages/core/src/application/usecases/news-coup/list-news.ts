import { authorize } from '../../../domain/policy';
import { visiblePostsOnly } from '../../../domain/post';
import type { UseCase, UseCaseDependencies } from '../types';
import { toNewsItemOutput, type NewsItemOutput } from './news-output';
import { loadMembersById } from './post-people';

export const listNewsAction = 'news.list' as const;

export type ListNewsDeps = Pick<UseCaseDependencies, 'news' | 'members'>;

export type ListNewsOutput = NewsItemOutput[];

/** 동문 소식 전체. 날짜 최신순(compareNews), 숨김 게시물은 뺀다. 종류 필터와 검색은 화면에서 한다. */
export function createListNews(deps: ListNewsDeps): UseCase<void, ListNewsOutput> {
  return {
    action: listNewsAction,
    async execute(viewer) {
      authorize(viewer, listNewsAction);
      const posts = await deps.news.list(visiblePostsOnly);
      const members = await loadMembersById(deps.members, posts.map((post) => post.authorId));
      return posts.map((post) => toNewsItemOutput(post, members, viewer));
    },
  };
}
