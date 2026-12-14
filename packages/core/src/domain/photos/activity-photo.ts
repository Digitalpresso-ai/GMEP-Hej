import type { CalendarDate } from '../calendar-date';
import { compareIds, type AuthoredPost } from '../post';

export interface ActivityPhoto extends AuthoredPost {
  /** 원본의 저장소 경로. activityPhotoPath 규칙이며 서명 주소가 아니다. */
  path: string;
  /** 목록용 작은 사진의 저장소 경로. 없으면 목록에도 원본을 쓴다. */
  thumbnailPath: string | null;
  /** 행사·모임 이름. 같은 이름의 사진이 한 앨범이 된다. */
  eventName: string;
  /** 행사 날짜 */
  date: CalendarDate;
  /** 값이 없으면 속성이 없다. */
  caption?: string;
}

/** 최근 사진 순서(홈의 활동사진): 늦게 올린 순, 같으면 id 오름차순. 저장소 구현도 이 순서로 돌려준다. */
export function compareActivityPhotos(a: ActivityPhoto, b: ActivityPhoto): number {
  const created = b.createdAt.getTime() - a.createdAt.getTime();
  if (created !== 0) return created;
  return compareIds(a.id, b.id);
}

export interface PhotoAlbum {
  readonly eventName: string;
  /** 앨범 사진 중 가장 늦은 행사 날짜 */
  readonly date: CalendarDate;
  /** 먼저 올린 순, 같으면 id 오름차순 */
  readonly photos: ActivityPhoto[];
}

/** 앨범 이름으로 쓰기 전에 앞뒤 공백을 지운다. 대소문자와 가운데 공백은 그대로 구분한다. */
export function normalizeEventName(eventName: string): string {
  return eventName.trim();
}

/**
 * 행사명이 같은 사진을 앨범으로 묶는다(시안의 albumsOf).
 * 앨범 순서: 앨범 날짜 최신순, 같으면 행사명 오름차순.
 */
export function groupPhotosIntoAlbums(photos: readonly ActivityPhoto[]): PhotoAlbum[] {
  const byEvent = new Map<string, ActivityPhoto[]>();
  for (const photo of photos) {
    const key = normalizeEventName(photo.eventName);
    const list = byEvent.get(key);
    if (list) list.push(photo);
    else byEvent.set(key, [photo]);
  }
  const albums: PhotoAlbum[] = [...byEvent].map(([eventName, list]) => ({
    eventName,
    date: list.reduce((latest, photo) => (photo.date > latest ? photo.date : latest), list[0]!.date),
    photos: [...list].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || compareIds(a.id, b.id)),
  }));
  return albums.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : compareIds(a.eventName, b.eventName)));
}
