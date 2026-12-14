import {
  activityPhotoSchema,
  photoAlbumListResponseSchema,
  photoUploadUrlResponseSchema,
  type ActivityPhotoContentType,
  type ActivityPhotoResponse,
  type PhotoAlbumResponse,
  type UpdatePhotoRequest,
} from '@gmep-hej/contracts';
import { ApiError, apiRequest, apiSend } from './client';

// 활동사진 영역의 API 호출 함수. 요청·응답 타입은 @gmep-hej/contracts에서 가져오고 ./client의 apiRequest·apiSend로 호출한다.

export const PHOTO_UPLOAD_FAILED = '사진을 올리지 못했습니다. 잠시 후 다시 시도해 주세요.';

/** 행사명으로 묶은 앨범 목록. 승인 동문·관리자만 조회할 수 있다. */
export function listPhotoAlbums(signal?: AbortSignal): Promise<PhotoAlbumResponse[]> {
  return apiRequest('/api/photos', photoAlbumListResponseSchema, { signal });
}

/** 올릴 파일. 브라우저에서 줄인 원본과 목록용 작은 사진(만들지 못했으면 null) */
export type PreparedPhoto = {
  original: Blob & { type: ActivityPhotoContentType };
  thumbnail: (Blob & { type: ActivityPhotoContentType }) | null;
};

export type PhotoDetails = { eventName: string; date: string; caption?: string };

async function putToStorage(url: string, blob: Blob): Promise<void> {
  let uploaded: Response;
  try {
    // 서명 주소는 저장소의 다른 출처이므로 쿠키를 보내지 않는다.
    uploaded = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': blob.type },
      body: blob,
      credentials: 'omit',
    });
  } catch {
    throw new ApiError('network', PHOTO_UPLOAD_FAILED, 0);
  }
  if (!uploaded.ok) throw new ApiError('internal', PHOTO_UPLOAD_FAILED, uploaded.status);
}

/**
 * 사진 한 장을 올리고 등록한다.
 * 1) 원본·작은 사진의 서명된 업로드 주소를 받고 2) 두 주소로 파일을 직접 올린 뒤 3) 올린 경로로 사진을 등록한다.
 * 작은 사진 업로드만 실패하면 작은 사진 없이 등록한다(목록에 원본을 쓴다).
 */
export async function uploadActivityPhoto(photo: PreparedPhoto, details: PhotoDetails): Promise<ActivityPhotoResponse> {
  const { original, thumbnail } = await apiRequest('/api/photos/upload-url', photoUploadUrlResponseSchema, {
    method: 'POST',
    body: { contentType: photo.original.type, thumbnailContentType: photo.thumbnail?.type ?? photo.original.type },
  });
  await putToStorage(original.url, photo.original);
  let thumbnailPath: string | null = null;
  if (photo.thumbnail) {
    try {
      await putToStorage(thumbnail.url, photo.thumbnail);
      thumbnailPath = thumbnail.path;
    } catch {
      thumbnailPath = null;
    }
  }
  return apiRequest('/api/photos', activityPhotoSchema, {
    method: 'POST',
    body: { path: original.path, thumbnailPath, ...details },
  });
}

/** 행사명·날짜·설명을 바꾼다. 올린 사람 본인과 관리자만 할 수 있다. */
export function updatePhoto(photoId: string, body: UpdatePhotoRequest): Promise<ActivityPhotoResponse> {
  return apiRequest(`/api/photos/${encodeURIComponent(photoId)}`, activityPhotoSchema, { method: 'PATCH', body });
}

/** 사진을 지운다. 올린 사람 본인과 관리자만 할 수 있다. */
export function deletePhoto(photoId: string): Promise<void> {
  return apiSend(`/api/photos/${encodeURIComponent(photoId)}`, { method: 'DELETE' });
}
