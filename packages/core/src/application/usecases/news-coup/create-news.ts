import { createNewsPost, type NewsContentFields } from '../../../domain/news-coup/news';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';
import { assertNewsContent, toNewsItemOutput, type NewsItemOutput } from './news-output';
import { loadMembersById } from './post-people';

export const createNewsAction = 'news.create' as const;

export type CreateNewsDeps = Pick<UseCaseDependencies, 'news' | 'members' | 'clock' | 'ids'>;

/** 언론보도의 금액처럼 종류에 맞지 않는 항목은 저장하지 않는다. */
export type CreateNewsInput = NewsContentFields;

export type CreateNewsOutput = NewsItemOutput;

export function createCreateNews(deps: CreateNewsDeps): UseCase<CreateNewsInput, CreateNewsOutput> {
  return {
    action: createNewsAction,
    async execute(viewer, input) {
      authorize(viewer, createNewsAction);
      const authorId = viewerMemberId(viewer);
      assertNewsContent(input);
      const post = createNewsPost({ id: deps.ids.next(), authorId, createdAt: deps.clock.now(), content: input });
      await deps.news.save(post);
      const members = await loadMembersById(deps.members, [authorId]);
      return toNewsItemOutput(post, members, viewer);
    },
  };
}
