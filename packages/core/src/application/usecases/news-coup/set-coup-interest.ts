import { Conflict, NotFound } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import { visiblePostsOnly } from '../../../domain/post';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';
import { coupNotFoundMessage } from './update-coup';

export const setCoupInterestAction = 'coup.toggleInterest' as const;

export type SetCoupInterestDeps = Pick<UseCaseDependencies, 'coups' | 'coupInterests' | 'clock'>;

export interface SetCoupInterestInput {
  readonly coupId: string;
  /** true면 '함께하고 싶어요'를 표시하고 false면 취소한다. 이미 그 상태여도 성공한다. */
  readonly interested: boolean;
}

export interface SetCoupInterestOutput {
  readonly interested: boolean;
  readonly interestCount: number;
}

/**
 * 함께할 기회에 관심을 표시하거나 취소한다. 시안 규칙: 본인 글에는 표시할 수 없고,
 * 모집 중이 아닌 기회에는 새로 표시할 수 없다(취소는 할 수 있다). 성과 글에는 관심 표시가 없다.
 */
export function createSetCoupInterest(deps: SetCoupInterestDeps): UseCase<SetCoupInterestInput, SetCoupInterestOutput> {
  return {
    action: setCoupInterestAction,
    async execute(viewer, input) {
      authorize(viewer, setCoupInterestAction);
      const memberId = viewerMemberId(viewer);
      const post = await deps.coups.findById(input.coupId, visiblePostsOnly);
      if (post === null) throw new NotFound(coupNotFoundMessage);
      if (post.kind !== 'opportunity') throw new Conflict('함께할 기회에만 관심을 표시할 수 있습니다.');

      const already = await deps.coupInterests.exists(post.id, memberId);
      if (input.interested && !already) {
        if (post.authorId === memberId) throw new Conflict('본인 글에는 관심을 표시할 수 없습니다.');
        if (post.recruitStatus !== 'open') throw new Conflict('모집 중인 기회에만 관심을 표시할 수 있습니다.');
        await deps.coupInterests.add({ coupId: post.id, memberId, createdAt: deps.clock.now() });
      } else if (!input.interested && already) {
        await deps.coupInterests.remove(post.id, memberId);
      }
      const counts = await deps.coupInterests.countByCoups([post.id]);
      return { interested: input.interested, interestCount: counts.get(post.id) ?? 0 };
    },
  };
}
