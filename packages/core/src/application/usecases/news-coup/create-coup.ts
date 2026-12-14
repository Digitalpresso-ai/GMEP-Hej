import { Validation } from '../../../domain/errors';
import { createCoupPost, type CoupContent } from '../../../domain/news-coup/coup-content';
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

/** 기회 또는 성과. 성과의 photoPath는 requestCoupPhotoUpload가 이 회원에게 발급한 경로이거나 null이다. */
export type CreateCoupInput = CoupContent;

export type CreateCoupOutput = CoupPostOutput;

export const photoPathRetryMessage = '사진을 다시 올려 주세요.';

export function createCreateCoup(deps: CreateCoupDeps): UseCase<CreateCoupInput, CreateCoupOutput> {
  return {
    action: createCoupAction,
    async execute(viewer, input) {
      authorize(viewer, createCoupAction);
      const authorId = viewerMemberId(viewer);
      assertCoupContentFormat(input);
      let content: CoupContent = input;
      if (input.kind === 'achievement') {
        if (input.photoPath !== null && !isOwnCoupPhotoPath(authorId, input.photoPath)) {
          throw new Validation(undefined, [{ path: 'photoPath', message: photoPathRetryMessage }]);
        }
        content = { ...input, partnerMemberIds: await checkPartnerMembers(deps.members, input.partnerMemberIds) };
      }
      const post = createCoupPost({ id: deps.ids.next(), authorId, createdAt: deps.clock.now(), content });
      await deps.coups.save(post);
      return loadCoupPostOutput(deps, viewer, post);
    },
  };
}
