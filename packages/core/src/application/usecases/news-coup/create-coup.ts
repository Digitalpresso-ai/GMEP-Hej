import { Validation } from '../../../domain/errors';
import {
  createCoupPost,
  type CoupAchievementContent,
  type CoupContent,
  type CoupOpportunityContent,
} from '../../../domain/news-coup/coup-content';
import { isOwnCoupPhotoPath } from '../../../domain/news-coup/coup-photo-path';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';
import {
  assertCoupContentFormat,
  checkPartnerMembers,
  loadCoupPostOutput,
  type CoupOutputDeps,
  type CoupPostOutput,
} from './coup-output';

export const createCoupAction = 'coup.create' as const;

export type CreateCoupDeps = CoupOutputDeps & Pick<UseCaseDependencies, 'coups' | 'ids'>;

/**
 * 등록·수정 입력. 성과의 photoPath는 requestCoupPhotoUpload가 고치는 회원에게 발급한 경로이고, null이면 사진이 없다.
 * 응답에 저장소 경로를 내보내지 않으므로, 수정할 때 photoPath를 생략하면 지금 사진을 유지한다. 등록할 때 생략하면 null이다.
 */
export type CoupAchievementInputContent = Omit<CoupAchievementContent, 'photoPath'> & { readonly photoPath?: string | null };
export type CoupInputContent = CoupOpportunityContent | CoupAchievementInputContent;

export type CreateCoupInput = CoupInputContent;

export type CreateCoupOutput = CoupPostOutput;

export const photoPathRetryMessage = '사진을 다시 올려 주세요.';

export function createCreateCoup(deps: CreateCoupDeps): UseCase<CreateCoupInput, CreateCoupOutput> {
  return {
    action: createCoupAction,
    async execute(viewer, input) {
      authorize(viewer, createCoupAction);
      const authorId = viewerMemberId(viewer);
      assertCoupContentFormat(input);
      let content: CoupContent;
      if (input.kind === 'achievement') {
        const photoPath = input.photoPath ?? null;
        if (photoPath !== null && !isOwnCoupPhotoPath(authorId, photoPath)) {
          throw new Validation(undefined, [{ path: 'photoPath', message: photoPathRetryMessage }]);
        }
        content = { ...input, photoPath, partnerMemberIds: await checkPartnerMembers(deps.members, input.partnerMemberIds) };
      } else {
        content = input;
      }
      const post = createCoupPost({ id: deps.ids.next(), authorId, createdAt: deps.clock.now(), content });
      await deps.coups.save(post);
      return loadCoupPostOutput(deps, viewer, post);
    },
  };
}
