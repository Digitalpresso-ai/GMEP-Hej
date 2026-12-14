import {
  myApplicationResponseSchema,
  PHOTO_CONTENT_TYPES,
  photoUploadResponseSchema,
  setPhotoResponseSchema,
  type MyApplicationResponse,
  type UpdateMyApplicationRequest,
} from '@gmep-hej/contracts';
import { ApiError, apiRequest } from './client';

/** 사진 형식이 맞지 않을 때의 문구. contracts의 photoUploadRequestSchema 문구와 같다. */
export const PHOTO_TYPE_MESSAGE = 'JPG, PNG, WebP 사진만 올릴 수 있습니다.';
export const PHOTO_UPLOAD_FAILED = '사진을 올리지 못했습니다. 잠시 후 다시 시도해 주세요.';

/** 내 신청서(본인 레코드). 승인 대기·승인 동문·관리자가 조회한다. */
export function getMyApplication(signal?: AbortSignal): Promise<MyApplicationResponse> {
  return apiRequest('/api/me/application', myApplicationResponseSchema, { signal });
}

/** 내 신청서를 통째로 바꾼다. 비워 둔 선택 항목은 값 없음으로 저장된다. */
export function updateMyApplication(body: UpdateMyApplicationRequest): Promise<MyApplicationResponse> {
  return apiRequest('/api/me/application', myApplicationResponseSchema, { method: 'PUT', body });
}

type PhotoContentType = (typeof PHOTO_CONTENT_TYPES)[number];

function isPhotoType(type: string): type is PhotoContentType {
  return (PHOTO_CONTENT_TYPES as readonly string[]).includes(type);
}

/**
 * 프로필 사진을 올리고 새 사진 주소를 돌려준다.
 * 1) API에서 서명된 업로드 주소를 받고 2) 그 주소로 파일을 직접 올린 뒤 3) 올린 경로를 내 사진으로 지정한다.
 */
export async function uploadProfilePhoto(file: File): Promise<string | null> {
  if (!isPhotoType(file.type)) throw new ApiError('validation', PHOTO_TYPE_MESSAGE, 0, { photo: PHOTO_TYPE_MESSAGE });
  const { path, url } = await apiRequest('/api/me/photo/upload-url', photoUploadResponseSchema, {
    method: 'POST',
    body: { contentType: file.type },
  });
  let uploaded: Response;
  try {
    // 서명 주소는 저장소의 다른 출처이므로 쿠키를 보내지 않는다.
    uploaded = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file,
      credentials: 'omit',
    });
  } catch {
    throw new ApiError('network', PHOTO_UPLOAD_FAILED, 0);
  }
  if (!uploaded.ok) throw new ApiError('internal', PHOTO_UPLOAD_FAILED, uploaded.status);
  const { photoUrl } = await apiRequest('/api/me/photo', setPhotoResponseSchema, { method: 'PUT', body: { path } });
  return photoUrl;
}

/** 프로필 사진을 지운다. */
export async function removeProfilePhoto(): Promise<void> {
  await apiRequest('/api/me/photo', setPhotoResponseSchema, { method: 'PUT', body: { path: null } });
}
