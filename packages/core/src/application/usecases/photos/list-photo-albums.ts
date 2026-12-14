import { groupPhotosIntoAlbums } from '../../../domain/photos/activity-photo';
import { authorize } from '../../../domain/policy';
import { visiblePostsOnly } from '../../../domain/post';
import type { CalendarDate } from '../../../domain/calendar-date';
import type { UseCase, UseCaseDependencies } from '../types';
import { loadActivityPhotoUrls, toActivityPhotoOutput, type ActivityPhotoOutput } from './photo-output';

export const listPhotoAlbumsAction = 'photo.list' as const;

export type ListPhotoAlbumsDeps = Pick<UseCaseDependencies, 'photos' | 'storage'>;

export interface PhotoAlbumOutput {
  readonly eventName: string;
  /** 앨범 사진 중 가장 늦은 행사 날짜 */
  readonly date: CalendarDate;
  /** 먼저 올린 순 */
  readonly photos: ActivityPhotoOutput[];
}

export type ListPhotoAlbumsOutput = PhotoAlbumOutput[];

/** 행사명으로 묶은 앨범 목록. 숨김 사진은 빠진다. 조회 주소는 모든 사진의 경로를 한 번에 넘겨 받는다. */
export function createListPhotoAlbums(deps: ListPhotoAlbumsDeps): UseCase<void, ListPhotoAlbumsOutput> {
  return {
    action: listPhotoAlbumsAction,
    async execute(viewer) {
      authorize(viewer, listPhotoAlbumsAction);
      const photos = await deps.photos.list(visiblePostsOnly);
      const urls = await loadActivityPhotoUrls(deps.storage, photos);
      return groupPhotosIntoAlbums(photos).map((album) => ({
        eventName: album.eventName,
        date: album.date,
        photos: album.photos.map((photo) => toActivityPhotoOutput(photo, urls, viewer)),
      }));
    },
  };
}
