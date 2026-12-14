import type { UseCase, UseCaseDependencies } from '../types';
import { findOwnedPhoto, storedPathsOf } from './photo-output';

export const deletePhotoAction = 'photo.delete' as const;

export type DeletePhotoDeps = Pick<UseCaseDependencies, 'photos' | 'storage'>;

export interface DeletePhotoInput {
  readonly photoId: string;
}

/**
 * DB 행을 먼저 지우고 저장소 파일을 지운다. 파일을 먼저 지우고 행 삭제가 실패하면 앨범에 깨진 사진이 남는다.
 * 행을 지운 뒤 파일 삭제가 실패하면 어느 행도 그 경로를 가리키지 않아 화면에는 보이지 않으므로,
 * 파일 삭제 실패는 사진 삭제 실패로 알리지 않는다.
 */
export function createDeletePhoto(deps: DeletePhotoDeps): UseCase<DeletePhotoInput, void> {
  return {
    action: deletePhotoAction,
    async execute(viewer, input) {
      const photo = await findOwnedPhoto(viewer, deletePhotoAction, input.photoId, deps.photos);

      await deps.photos.delete(photo.id);
      await deps.storage.delete(storedPathsOf(photo)).catch(() => undefined);
    },
  };
}
