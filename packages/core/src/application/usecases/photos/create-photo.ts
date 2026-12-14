import { Validation } from '../../../domain/errors';
import type { ActivityPhoto } from '../../../domain/photos/activity-photo';
import { isOwnActivityPhotoPair } from '../../../domain/photos/activity-photo-path';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';
import {
  loadActivityPhotoUrls,
  toActivityPhotoOutput,
  toPhotoDetails,
  type ActivityPhotoOutput,
  type PhotoDetailsInput,
} from './photo-output';

export const createPhotoAction = 'photo.create' as const;

export type CreatePhotoDeps = Pick<UseCaseDependencies, 'photos' | 'storage' | 'ids' | 'clock'>;

export interface CreatePhotoInput extends PhotoDetailsInput {
  /** requestPhotoUpload가 돌려준 원본 경로 */
  readonly path: string;
  /** requestPhotoUpload가 돌려준 작은 사진 경로. 작은 사진을 올리지 못했으면 null */
  readonly thumbnailPath: string | null;
}

export type CreatePhotoOutput = ActivityPhotoOutput;

/**
 * 사진 한 장을 등록한다. 여러 장은 web이 한 장씩 업로드·등록해, 중간에 실패해도 앞에서 등록한 사진은 남고
 * 성공한 장수를 알 수 있다. 같은 원본 경로를 두 번 등록하면 저장소가 Conflict를 발생시킨다.
 */
export function createCreatePhoto(deps: CreatePhotoDeps): UseCase<CreatePhotoInput, CreatePhotoOutput> {
  return {
    action: createPhotoAction,
    async execute(viewer, input) {
      authorize(viewer, createPhotoAction);
      const memberId = viewerMemberId(viewer);
      if (!isOwnActivityPhotoPair(memberId, input.path, input.thumbnailPath)) {
        throw new Validation(undefined, [{ path: 'path', message: '사진을 다시 올려 주세요.' }]);
      }
      const details = toPhotoDetails(input);

      const photo: ActivityPhoto = {
        id: deps.ids.next(),
        path: input.path,
        thumbnailPath: input.thumbnailPath,
        ...details,
        authorId: memberId,
        hiddenAt: null,
        createdAt: deps.clock.now(),
      };
      await deps.photos.save(photo);

      const urls = await loadActivityPhotoUrls(deps.storage, [photo]);
      return toActivityPhotoOutput(photo, urls, viewer);
    },
  };
}
