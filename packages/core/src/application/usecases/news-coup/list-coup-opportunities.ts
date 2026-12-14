import { authorize } from '../../../domain/policy';
import { visiblePostsOnly } from '../../../domain/post';
import type { UseCase, UseCaseDependencies } from '../types';
import { loadOpportunityOutputs, type CoupOpportunityOutput, type CoupOutputDeps } from './coup-output';

export const listCoupOpportunitiesAction = 'coup.list' as const;

export type ListCoupOpportunitiesDeps = CoupOutputDeps & Pick<UseCaseDependencies, 'coups'>;

export type ListCoupOpportunitiesOutput = CoupOpportunityOutput[];

/**
 * 함께할 기회 전체. 모집 중 → 구성 완료 → 마감, 같으면 마감일이 이른 순(compareCoupOpportunities).
 * 관심 수, 내가 관심을 표시했는지, 마감까지 남은 일수를 붙인다. 카테고리 필터는 화면에서 한다.
 */
export function createListCoupOpportunities(
  deps: ListCoupOpportunitiesDeps,
): UseCase<void, ListCoupOpportunitiesOutput> {
  return {
    action: listCoupOpportunitiesAction,
    async execute(viewer) {
      authorize(viewer, listCoupOpportunitiesAction);
      const posts = await deps.coups.listOpportunities(visiblePostsOnly);
      return loadOpportunityOutputs(deps, viewer, posts);
    },
  };
}
