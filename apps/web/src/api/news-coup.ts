// 소식·Co-up·홈 요약 API 호출 함수. 요청·응답 타입은 @gmep-hej/contracts에서 가져온다.
import {
  coupAchievementListResponseSchema,
  coupInterestedListResponseSchema,
  coupInterestResponseSchema,
  coupOpportunityListResponseSchema,
  coupPostSchema,
  homeSummaryResponseSchema,
  newsItemSchema,
  newsListResponseSchema,
  PHOTO_CONTENT_TYPES,
  photoUploadResponseSchema,
  type CoupAchievement,
  type CoupInput,
  type CoupInterestedMember,
  type CoupInterestResponse,
  type CoupOpportunity,
  type CoupPost,
  type HomeSummaryResponse,
  type NewsInput,
  type NewsItem,
} from '@gmep-hej/contracts';
import { PHOTO_TYPE_MESSAGE, PHOTO_UPLOAD_FAILED } from './application';
import { ApiError, apiRequest, apiSend } from './client';

const segment = encodeURIComponent;

export function getHomeSummary(signal?: AbortSignal): Promise<HomeSummaryResponse> {
  return apiRequest('/api/home', homeSummaryResponseSchema, { signal });
}

/** 소식 전체. 날짜 최신순. 종류 필터와 검색은 화면에서 한다. */
export function listNews(signal?: AbortSignal): Promise<NewsItem[]> {
  return apiRequest('/api/news', newsListResponseSchema, { signal });
}

export function createNews(body: NewsInput): Promise<NewsItem> {
  return apiRequest('/api/news', newsItemSchema, { method: 'POST', body });
}

/** 전체 교체. 비워 둔 선택 항목은 값 없음으로 저장된다. */
export function updateNews(newsId: string, body: NewsInput): Promise<NewsItem> {
  return apiRequest(`/api/news/${segment(newsId)}`, newsItemSchema, { method: 'PUT', body });
}

export function deleteNews(newsId: string): Promise<void> {
  return apiSend(`/api/news/${segment(newsId)}`, { method: 'DELETE' });
}

/** 함께할 기회. 모집 상태 → 마감일 순 */
export function listCoupOpportunities(signal?: AbortSignal): Promise<CoupOpportunity[]> {
  return apiRequest('/api/coups/opportunities', coupOpportunityListResponseSchema, { signal });
}

/** 함께 해낸 성과. 성과 날짜 최신순 */
export function listCoupAchievements(signal?: AbortSignal): Promise<CoupAchievement[]> {
  return apiRequest('/api/coups/achievements', coupAchievementListResponseSchema, { signal });
}

export function createCoup(body: CoupInput): Promise<CoupPost> {
  return apiRequest('/api/coups', coupPostSchema, { method: 'POST', body });
}

export function updateCoup(coupId: string, body: CoupInput): Promise<CoupPost> {
  return apiRequest(`/api/coups/${segment(coupId)}`, coupPostSchema, { method: 'PUT', body });
}

export function deleteCoup(coupId: string): Promise<void> {
  return apiSend(`/api/coups/${segment(coupId)}`, { method: 'DELETE' });
}

/** '함께하고 싶어요'를 켜거나 끈다. 같은 요청을 다시 보내도 결과가 같다. */
export function setCoupInterest(coupId: string, interested: boolean): Promise<CoupInterestResponse> {
  return apiRequest(`/api/coups/${segment(coupId)}/interest`, coupInterestResponseSchema, {
    method: interested ? 'PUT' : 'DELETE',
  });
}

/** 관심자 명단. 작성자와 관리자만 받는다. */
export function listCoupInterested(coupId: string, signal?: AbortSignal): Promise<CoupInterestedMember[]> {
  return apiRequest(`/api/coups/${segment(coupId)}/interests`, coupInterestedListResponseSchema, { signal });
}

type PhotoContentType = (typeof PHOTO_CONTENT_TYPES)[number];

function isPhotoType(type: string): type is PhotoContentType {
  return (PHOTO_CONTENT_TYPES as readonly string[]).includes(type);
}

/**
 * 성과 대표 사진을 올리고 저장소 경로를 돌려준다. 돌려받은 경로를 등록·수정 요청의 photoPath로 보낸다.
 * 1) API에서 서명된 업로드 주소를 받고 2) 그 주소로 파일을 직접 올린다.
 */
export async function uploadCoupPhoto(file: File): Promise<string> {
  if (!isPhotoType(file.type)) throw new ApiError('validation', PHOTO_TYPE_MESSAGE, 0, { photo: PHOTO_TYPE_MESSAGE });
  const { path, url } = await apiRequest('/api/coups/photo/upload-url', photoUploadResponseSchema, {
    method: 'POST',
    body: { contentType: file.type },
  });
  let uploaded: Response;
  try {
    // 서명 주소는 저장소의 다른 출처이므로 쿠키를 보내지 않는다.
    uploaded = await fetch(url, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file, credentials: 'omit' });
  } catch {
    throw new ApiError('network', PHOTO_UPLOAD_FAILED, 0);
  }
  if (!uploaded.ok) throw new ApiError('internal', PHOTO_UPLOAD_FAILED, uploaded.status);
  return path;
}
