import type { UseCase, UseCaseDependencies } from '../types';
import {
  findOwnedPhoto,
  loadActivityPhotoUrls,
  toActivityPhotoOutput,
  toPhotoDetails,
  withPhotoDetails,
  type ActivityPhotoOutput,
  type PhotoDetailsInput,
} from './photo-output';

export const updatePhotoAction = 'photo.update' as const;

export type UpdatePhotoDeps = Pick<UseCaseDependencies, 'photos' | 'storage'>;

export interface UpdatePhotoInput extends PhotoDetailsInput {
  readonly photoId: string;
}

export type UpdatePhotoOutput = ActivityPhotoOutput;

/** 행사명·날짜·설명을 통째로 바꾼다. 올린 사람 본인 또는 관리자만. 숨김 사진은 찾을 수 없다. */
export function createUpdatePhoto(deps: UpdatePhotoDeps): UseCase<UpdatePhotoInput, UpdatePhotoOutput> {
  return {
    action: updatePhotoAction,
    async execute(viewer, input) {
      const photo = await findOwnedPhoto(viewer, updatePhotoAction, input.photoId, deps.photos);

      const updated = withPhotoDetails(photo, toPhotoDetails(input));
      await deps.photos.save(updated);

      const urls = await loadActivityPhotoUrls(deps.storage, [updated]);
      return toActivityPhotoOutput(updated, urls, viewer);
    },
  };
}
