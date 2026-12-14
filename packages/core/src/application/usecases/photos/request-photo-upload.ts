import type { SignedUpload } from '../../ports/file-storage';
import { Validation, type ValidationIssue } from '../../../domain/errors';
import { isPostImageContentType, postImageContentTypes } from '../../../domain/image-content-type';
import { activityPhotoPath } from '../../../domain/photos/activity-photo-path';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';

export const requestPhotoUploadAction = 'photo.create' as const;

export type RequestPhotoUploadDeps = Pick<UseCaseDependencies, 'storage' | 'ids'>;

export interface RequestPhotoUploadInput {
  /** 원본 형식. image/jpeg, image/png, image/webp */
  readonly contentType: string;
  /** 목록용 작은 사진 형식 */
  readonly thumbnailContentType: string;
}

/** 사진 한 장의 업로드 주소. 업로드가 끝나면 두 path를 createPhoto에 넘긴다. */
export interface RequestPhotoUploadOutput {
  readonly original: SignedUpload;
  readonly thumbnail: SignedUpload;
}

/** 원본과 작은 사진을 같은 파일 ID 폴더에 둔다. 파일 ID는 요청마다 새로 받는다. */
export function createRequestPhotoUpload(
  deps: RequestPhotoUploadDeps,
): UseCase<RequestPhotoUploadInput, RequestPhotoUploadOutput> {
  return {
    action: requestPhotoUploadAction,
    async execute(viewer, input) {
      authorize(viewer, requestPhotoUploadAction);
      const memberId = viewerMemberId(viewer);
      const { contentType, thumbnailContentType } = input;
      if (!isPostImageContentType(contentType) || !isPostImageContentType(thumbnailContentType)) {
        const message = `사진 형식은 ${Object.keys(postImageContentTypes).join(', ')}만 올릴 수 있습니다.`;
        const issues: ValidationIssue[] = [];
        if (!isPostImageContentType(contentType)) issues.push({ path: 'contentType', message });
        if (!isPostImageContentType(thumbnailContentType)) issues.push({ path: 'thumbnailContentType', message });
        throw new Validation(undefined, issues);
      }

      const fileId = deps.ids.next();
      const original = await deps.storage.createUploadUrl(
        activityPhotoPath({ memberId, fileId, variant: 'original', contentType }),
        { contentType },
      );
      const thumbnail = await deps.storage.createUploadUrl(
        activityPhotoPath({ memberId, fileId, variant: 'thumbnail', contentType: thumbnailContentType }),
        { contentType: thumbnailContentType },
      );
      return {
        original: { path: original.path, url: original.url },
        thumbnail: { path: thumbnail.path, url: thumbnail.url },
      };
    },
  };
}
