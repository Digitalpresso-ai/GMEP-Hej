// 활동사진 영역의 유스케이스. 파일 하나에 유스케이스 하나를 두고, 이 파일에서 다시 내보내고 아래 목록에 등록한다.
// 목록에 등록한 유스케이스는 전체 목록(../index.ts의 useCases)과 역할 표 테스트에 자동으로 포함된다.
import type { UseCaseEntry } from '../types';
import { createCreatePhoto, createPhotoAction } from './create-photo';
import { createDeletePhoto, deletePhotoAction } from './delete-photo';
import { createListPhotoAlbums, listPhotoAlbumsAction } from './list-photo-albums';
import { createRequestPhotoUpload, requestPhotoUploadAction } from './request-photo-upload';
import { createUpdatePhoto, updatePhotoAction } from './update-photo';

export * from './photo-output';
export * from './list-photo-albums';
export * from './request-photo-upload';
export * from './create-photo';
export * from './update-photo';
export * from './delete-photo';

export const photoUseCases: readonly UseCaseEntry[] = [
  { name: 'listPhotoAlbums', action: listPhotoAlbumsAction, create: createListPhotoAlbums },
  { name: 'requestPhotoUpload', action: requestPhotoUploadAction, create: createRequestPhotoUpload },
  { name: 'createPhoto', action: createPhotoAction, create: createCreatePhoto },
  { name: 'updatePhoto', action: updatePhotoAction, create: createUpdatePhoto },
  { name: 'deletePhoto', action: deletePhotoAction, create: createDeletePhoto },
];
