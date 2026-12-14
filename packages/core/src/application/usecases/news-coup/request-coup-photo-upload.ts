import { Validation } from '../../../domain/errors';
import { isPostImageContentType } from '../../../domain/image-content-type';
import { coupPhotoPath } from '../../../domain/news-coup/coup-photo-path';
import { authorize } from '../../../domain/policy';
import type { SignedUpload } from '../../ports/file-storage';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';

export const requestCoupPhotoUploadAction = 'coup.create' as const;

export type RequestCoupPhotoUploadDeps = Pick<UseCaseDependencies, 'storage' | 'ids'>;

export interface RequestCoupPhotoUploadInput {
  /** postImageContentTypes의 형식 */
  readonly contentType: string;
}

/** path는 업로드가 끝난 뒤 성과 등록·수정의 photoPath로 넘긴다. url은 만료 시간이 있는 업로드 주소다. */
export type RequestCoupPhotoUploadOutput = SignedUpload;

/** 성과 대표 사진 업로드 주소. 경로에 요청한 회원 ID를 넣어, 저장할 때 본인이 받은 경로인지 확인한다. */
export function createRequestCoupPhotoUpload(
  deps: RequestCoupPhotoUploadDeps,
): UseCase<RequestCoupPhotoUploadInput, RequestCoupPhotoUploadOutput> {
  return {
    action: requestCoupPhotoUploadAction,
    async execute(viewer, input) {
      authorize(viewer, requestCoupPhotoUploadAction);
      const memberId = viewerMemberId(viewer);
      const { contentType } = input;
      if (!isPostImageContentType(contentType)) {
        throw new Validation(undefined, [{ path: 'contentType', message: 'JPG, PNG, WebP 사진만 올릴 수 있습니다.' }]);
      }
      const upload = await deps.storage.createUploadUrl(coupPhotoPath(memberId, deps.ids.next(), contentType), {
        contentType,
      });
      return { path: upload.path, url: upload.url };
    },
  };
}
