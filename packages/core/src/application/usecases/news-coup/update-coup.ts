import { Validation } from '../../../domain/errors';
import { updateCoupPost, type CoupContent } from '../../../domain/news-coup/coup-content';
import { isOwnCoupPhotoPath } from '../../../domain/news-coup/coup-photo-path';
import { visiblePostsOnly } from '../../../domain/post';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';
import { authorizeOwnedPost } from './authorize-owned-post';
import {
  assertCoupContentFormat,
  checkPartnerMembers,
  loadCoupPostOutput,
  type CoupOutputDeps,
  type CoupPostOutput,
} from './coup-output';
import { photoPathRetryMessage, type CoupInputContent } from './create-coup';

export const updateCoupAction = 'coup.update' as const;

export type UpdateCoupDeps = CoupOutputDeps & Pick<UseCaseDependencies, 'coups'>;

/** 전체 교체. 구분(kind)은 등록할 때의 구분과 같아야 한다. 성과의 photoPath를 생략하면 지금 사진을 유지한다. */
export type UpdateCoupInput = CoupInputContent & { readonly coupId: string };

export type UpdateCoupOutput = CoupPostOutput;

export const coupNotFoundMessage = 'Co-up 글을 찾을 수 없습니다.';

/**
 * 작성자 본인 또는 관리자만 고친다. 성과 사진은 지금 저장된 경로를 유지하거나, 고치는 회원이 받은 새 경로로 바꾼다.
 * 사진을 바꾸거나 지우면 저장한 뒤 이전 파일을 삭제한다. 먼저 삭제하면 저장이 실패했을 때 글이 지워진 파일을 가리킨다.
 */
export function createUpdateCoup(deps: UpdateCoupDeps): UseCase<UpdateCoupInput, UpdateCoupOutput> {
  return {
    action: updateCoupAction,
    async execute(viewer, input) {
      const post = await authorizeOwnedPost(
        viewer,
        updateCoupAction,
        input.coupId,
        (id) => deps.coups.findById(id, visiblePostsOnly),
        coupNotFoundMessage,
      );
      if (post.kind !== input.kind) {
        throw new Validation(undefined, [{ path: 'kind', message: '등록한 구분은 바꿀 수 없습니다.' }]);
      }
      assertCoupContentFormat(input);
      let content: CoupContent;
      let replacedPhoto: string | null = null;
      if (input.kind === 'achievement') {
        if (post.kind !== 'achievement') throw new RangeError('구분 확인을 지났는데 구분이 다릅니다.');
        const photoPath = input.photoPath === undefined ? post.photoPath : input.photoPath;
        if (photoPath !== null && photoPath !== post.photoPath && !isOwnCoupPhotoPath(viewerMemberId(viewer), photoPath)) {
          throw new Validation(undefined, [{ path: 'photoPath', message: photoPathRetryMessage }]);
        }
        if (post.photoPath !== null && post.photoPath !== photoPath) replacedPhoto = post.photoPath;
        content = { ...input, photoPath, partnerMemberIds: await checkPartnerMembers(deps.members, input.partnerMemberIds) };
      } else {
        content = input;
      }
      const updated = updateCoupPost(post, content);
      await deps.coups.save(updated);
      if (replacedPhoto !== null) await deps.storage.delete([replacedPhoto]);
      return loadCoupPostOutput(deps, viewer, updated);
    },
  };
}
