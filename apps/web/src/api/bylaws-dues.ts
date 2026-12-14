// 정관·회비·기수 관리 영역의 API 호출 함수. 요청·응답 타입은 @gmep-hej/contracts에서 가져오고 ./client의 apiRequest·apiSend로 호출한다.
import {
  adminCohortListResponseSchema,
  adminCohortSchema,
  bylawsResponseSchema,
  bylawsRevisionListResponseSchema,
  duesPaymentListResponseSchema,
  duesViewResponseSchema,
  setDuesPaymentResponseSchema,
  updateDuesSettingsResponseSchema,
  type AdminCohort,
  type BylawsResponse,
  type BylawsRevisionSummary,
  type DuesPaymentListResponse,
  type DuesViewResponse,
  type ReviseBylawsRequest,
  type SetDuesPaymentResponse,
  type UpdateDuesSettingsRequest,
  type UpdateDuesSettingsResponse,
} from '@gmep-hej/contracts';
import { apiRequest, apiSend } from './client';

/** 최신 판. 판이 없으면 not_found(404) ApiError */
export function getBylaws(signal?: AbortSignal): Promise<BylawsResponse> {
  return apiRequest('/api/bylaws', bylawsResponseSchema, { signal });
}

export function listBylawsRevisions(signal?: AbortSignal): Promise<BylawsRevisionSummary[]> {
  return apiRequest('/api/bylaws/revisions', bylawsRevisionListResponseSchema, { signal });
}

/** 관리자 전용. 그사이 다른 관리자가 개정했으면 conflict(409) ApiError */
export function reviseBylaws(body: ReviseBylawsRequest): Promise<BylawsResponse> {
  return apiRequest('/api/bylaws/revisions', bylawsResponseSchema, { method: 'POST', body });
}

/** 이번 달 회비 안내, 본인 납부 여부, 납부율 */
export function getDues(signal?: AbortSignal): Promise<DuesViewResponse> {
  return apiRequest('/api/dues', duesViewResponseSchema, { signal });
}

export function updateDuesSettings(body: UpdateDuesSettingsRequest): Promise<UpdateDuesSettingsResponse> {
  return apiRequest('/api/admin/dues/settings', updateDuesSettingsResponseSchema, { method: 'PUT', body });
}

/** month는 'YYYY-MM' */
export function listDuesPayments(month: string, signal?: AbortSignal): Promise<DuesPaymentListResponse> {
  return apiRequest(`/api/admin/dues/payments?month=${encodeURIComponent(month)}`, duesPaymentListResponseSchema, {
    signal,
  });
}

export function setDuesPayment(month: string, memberId: string, paid: boolean): Promise<SetDuesPaymentResponse> {
  return apiRequest(
    `/api/admin/dues/payments/${encodeURIComponent(month)}/${encodeURIComponent(memberId)}`,
    setDuesPaymentResponseSchema,
    { method: 'PUT', body: { paid } },
  );
}

export function listAdminCohorts(signal?: AbortSignal): Promise<AdminCohort[]> {
  return apiRequest('/api/admin/cohorts', adminCohortListResponseSchema, { signal });
}

export function addCohort(label: string): Promise<AdminCohort> {
  return apiRequest('/api/admin/cohorts', adminCohortSchema, { method: 'POST', body: { label } });
}

export function renameCohort(cohortId: string, label: string): Promise<AdminCohort> {
  return apiRequest(`/api/admin/cohorts/${encodeURIComponent(cohortId)}`, adminCohortSchema, {
    method: 'PATCH',
    body: { label },
  });
}

export function reorderCohorts(cohortIds: readonly string[]): Promise<AdminCohort[]> {
  return apiRequest('/api/admin/cohorts/order', adminCohortListResponseSchema, {
    method: 'PUT',
    body: { cohortIds },
  });
}

/** 회원이 쓰는 기수면 conflict(409) ApiError */
export function deleteCohort(cohortId: string): Promise<void> {
  return apiSend(`/api/admin/cohorts/${encodeURIComponent(cohortId)}`, { method: 'DELETE' });
}
