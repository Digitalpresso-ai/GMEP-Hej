import { NotFound, Validation } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';
import { canViewPhotos, loadPhotoUrls, photoUrlOf } from './member-output';
import { isOwnProfilePhotoPath } from './profile-photo-path';

export const setOwnPhotoAction = 'member.uploadOwnPhoto' as const;

export type SetOwnPhotoDeps = Pick<UseCaseDependencies, 'members' | 'storage'>;

export interface SetOwnPhotoInput {
  /** requestOwnPhotoUpload가 돌려준 경로. null이면 사진을 제거한다. */
  readonly path: string | null;
}

export interface SetOwnPhotoOutput {
  /** 승인 대기·반려 회원에게는 null */
  readonly photoUrl: string | null;
}

/**
 * 새 경로를 저장한 뒤 이전 사진 파일을 삭제한다.
 * 삭제를 먼저 하면 저장이 실패했을 때 회원 행이 지워진 파일을 가리킨다.
 */
export function createSetOwnPhoto(deps: SetOwnPhotoDeps): UseCase<SetOwnPhotoInput, SetOwnPhotoOutput> {
  return {
    action: setOwnPhotoAction,
    async execute(viewer, input) {
      authorize(viewer, setOwnPhotoAction);
      const memberId = viewerMemberId(viewer);
      const { path } = input;
      if (path !== null && !isOwnProfilePhotoPath(memberId, path)) {
        throw new Validation(undefined, [{ path: 'path', message: '사진을 다시 올려 주세요.' }]);
      }
      const member = await deps.members.findById(memberId);
      if (member === null) throw new NotFound('신청서를 찾을 수 없습니다.');

      const previous = member.photoPath;
      if (previous !== path) {
        await deps.members.save({ ...member, photoPath: path });
        if (previous !== null) await deps.storage.delete([previous]);
      }

      const urls = canViewPhotos(viewer) && path !== null ? await loadPhotoUrls(deps.storage, [{ photoPath: path }]) : new Map<string, string>();
      return { photoUrl: photoUrlOf(urls, path) };
    },
  };
}
