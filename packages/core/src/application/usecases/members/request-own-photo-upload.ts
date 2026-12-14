import { Validation } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { SignedUpload } from '../../ports/file-storage';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';
import { isProfilePhotoContentType, profilePhotoContentTypes, profilePhotoPath } from './profile-photo-path';

export const requestOwnPhotoUploadAction = 'member.uploadOwnPhoto' as const;

export type RequestOwnPhotoUploadDeps = Pick<UseCaseDependencies, 'storage' | 'ids'>;

export interface RequestOwnPhotoUploadInput {
  /** image/jpeg, image/png, image/webp */
  readonly contentType: string;
}

/** path는 업로드가 끝난 뒤 setOwnPhoto에 넘긴다. url은 만료 시간이 있는 업로드 주소다. */
export type RequestOwnPhotoUploadOutput = SignedUpload;

export function createRequestOwnPhotoUpload(
  deps: RequestOwnPhotoUploadDeps,
): UseCase<RequestOwnPhotoUploadInput, RequestOwnPhotoUploadOutput> {
  return {
    action: requestOwnPhotoUploadAction,
    async execute(viewer, input) {
      authorize(viewer, requestOwnPhotoUploadAction);
      const memberId = viewerMemberId(viewer);
      const { contentType } = input;
      if (!isProfilePhotoContentType(contentType)) {
        const allowed = Object.keys(profilePhotoContentTypes).join(', ');
        throw new Validation(undefined, [{ path: 'contentType', message: `사진 형식은 ${allowed}만 올릴 수 있습니다.` }]);
      }
      const path = profilePhotoPath(memberId, deps.ids.next(), contentType);
      const upload = await deps.storage.createUploadUrl(path, { contentType });
      return { path: upload.path, url: upload.url };
    },
  };
}
