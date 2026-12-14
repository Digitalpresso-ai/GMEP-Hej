import { authorize } from '../../../domain/policy';
import { visiblePostsOnly } from '../../../domain/post';
import type { UseCase, UseCaseDependencies } from '../types';
import { loadAchievementOutputs, type CoupAchievementOutput } from './coup-output';

export const listCoupAchievementsAction = 'coup.list' as const;

export type ListCoupAchievementsDeps = Pick<UseCaseDependencies, 'coups' | 'members' | 'storage'>;

export type ListCoupAchievementsOutput = CoupAchievementOutput[];

/** 함께 해낸 성과 전체. 성과 날짜 최신순. 함께한 동문의 이름과 성과 사진 조회 주소를 붙인다. */
export function createListCoupAchievements(
  deps: ListCoupAchievementsDeps,
): UseCase<void, ListCoupAchievementsOutput> {
  return {
    action: listCoupAchievementsAction,
    async execute(viewer) {
      authorize(viewer, listCoupAchievementsAction);
      const posts = await deps.coups.listAchievements(visiblePostsOnly);
      return loadAchievementOutputs(deps, viewer, posts);
    },
  };
}
