import { isCalendarDate, type CalendarDate } from '../../../domain/calendar-date';
import { NotFound, Validation, type ValidationIssue } from '../../../domain/errors';
import { normalizeEventName, type ActivityPhoto } from '../../../domain/photos/activity-photo';
import type { ActivityPhotoRepository } from '../../../domain/photos/activity-photo-repository';
import { allowedRoles, authorize, can, type Action } from '../../../domain/policy';
import { postOwnership, visiblePostsOnly } from '../../../domain/post';
import type { Viewer } from '../../../domain/viewer';
import type { FileStorage } from '../../ports/file-storage';

// 활동사진 유스케이스가 함께 쓰는 입력 확인, 응답 변환, 권한 검사.
// 응답에는 저장소 경로(path, thumbnailPath)를 넣지 않고 서명된 조회 주소만 넣는다.

export interface ActivityPhotoOutput {
  readonly id: string;
  readonly eventName: string;
  readonly date: CalendarDate;
  /** 값이 없으면 속성이 없다. */
  readonly caption?: string;
  readonly createdAt: Date;
  /** 원본 조회 주소. 저장소에 파일이 없으면 null */
  readonly url: string | null;
  /** 목록용 작은 사진 주소. 작은 사진이 없으면 원본 주소 */
  readonly thumbnailUrl: string | null;
  /** 이 viewer가 수정·삭제할 수 있는지(올린 사람 본인 또는 관리자). 화면의 버튼 표시용이다. */
  readonly canManage: boolean;
}

export interface PhotoDetailsInput {
  readonly eventName: string;
  /** 'YYYY-MM-DD' */
  readonly date: string;
  readonly caption?: string;
}

export interface PhotoDetails {
  readonly eventName: string;
  readonly date: CalendarDate;
  readonly caption?: string;
}

/** 행사명 앞뒤 공백을 지우고 날짜가 실제 달력 날짜인지 확인한다. 길이 제한은 contracts 스키마가 맡는다. */
export function toPhotoDetails(input: PhotoDetailsInput): PhotoDetails {
  const issues: ValidationIssue[] = [];
  const eventName = normalizeEventName(input.eventName);
  if (eventName === '') issues.push({ path: 'eventName', message: '행사·모임 이름을 입력해 주세요.' });
  if (!isCalendarDate(input.date)) issues.push({ path: 'date', message: '날짜를 확인해 주세요.' });
  if (issues.length > 0) throw new Validation(undefined, issues);
  const caption = input.caption?.trim();
  return caption ? { eventName, date: input.date, caption } : { eventName, date: input.date };
}

/** 사진 내용(행사명·날짜·설명)을 바꾼다. 입력에 설명이 없으면 설명을 지운다. */
export function withPhotoDetails(photo: ActivityPhoto, details: PhotoDetails): ActivityPhoto {
  const updated: ActivityPhoto = { ...photo, eventName: details.eventName, date: details.date };
  delete updated.caption;
  if (details.caption !== undefined) updated.caption = details.caption;
  return updated;
}

export const photoNotFoundMessage = '사진을 찾을 수 없습니다.';

/**
 * 수정·삭제(소유 조건 행동)의 권한 검사와 대상 조회. 순서:
 * 1. 역할이 정책 표에 없으면 저장소를 호출하기 전에 거부한다.
 * 2. 사진 ID가 비어 있거나 문자열이 아니면 대상 없이 검사한다. 정책 표 규칙대로 관리자만 통과하고 NotFound가 된다.
 *    라우트는 경로 변수로 ID를 넘기므로 정상 요청에서는 생기지 않는다.
 * 3. 숨김이 아닌 사진을 찾고, 없으면 NotFound, 있으면 올린 사람 본인 또는 관리자인지 검사한다.
 */
export async function findOwnedPhoto(
  viewer: Viewer,
  action: Action,
  photoId: unknown,
  photos: ActivityPhotoRepository,
): Promise<ActivityPhoto> {
  if (!allowedRoles(action).includes(viewer.role)) authorize(viewer, action);
  if (typeof photoId !== 'string' || photoId === '') {
    authorize(viewer, action);
    throw new NotFound(photoNotFoundMessage);
  }
  const photo = await photos.findById(photoId, visiblePostsOnly);
  if (photo === null) throw new NotFound(photoNotFoundMessage);
  authorize(viewer, action, postOwnership(photo));
  return photo;
}

/** 원본과 작은 사진 경로. 조회 주소 발급과 삭제에 쓴다. */
export function storedPathsOf(photo: ActivityPhoto): string[] {
  return photo.thumbnailPath === null ? [photo.path] : [photo.path, photo.thumbnailPath];
}

/** 원본·작은 사진 경로를 한 번에 넘겨 조회 주소를 받는다. 사진이 없으면 저장소를 호출하지 않는다. */
export async function loadActivityPhotoUrls(
  storage: FileStorage,
  photos: readonly ActivityPhoto[],
): Promise<ReadonlyMap<string, string>> {
  const paths = [...new Set(photos.flatMap(storedPathsOf))];
  if (paths.length === 0) return new Map();
  return storage.createViewUrls(paths);
}

export function toActivityPhotoOutput(
  photo: ActivityPhoto,
  urls: ReadonlyMap<string, string>,
  viewer: Viewer,
): ActivityPhotoOutput {
  const url = urls.get(photo.path) ?? null;
  const thumbnailUrl = (photo.thumbnailPath === null ? undefined : urls.get(photo.thumbnailPath)) ?? url;
  const output: ActivityPhotoOutput = {
    id: photo.id,
    eventName: photo.eventName,
    date: photo.date,
    createdAt: photo.createdAt,
    url,
    thumbnailUrl,
    canManage: can(viewer, 'photo.delete', postOwnership(photo)),
  };
  return photo.caption === undefined ? output : { ...output, caption: photo.caption };
}
