import {
  adminFlagChangeResponseSchema,
  applicationListResponseSchema,
  approveMemberResponseSchema,
  memberStatusChangeResponseSchema,
  pendingCountResponseSchema,
  type AdminFlagChangeResponse,
  type ApplicationItem,
  type ApproveMemberResponse,
  type MemberStatusChangeResponse,
} from '@gmep-hej/contracts';
import { apiRequest } from './client';

const memberPath = (memberId: string, action: string) =>
  `/api/admin/members/${encodeURIComponent(memberId)}/${action}`;

/** 승인 대기·반려 신청과 승인 동문 목록(관리자 전용). 관리자 여부와 승인 시각을 함께 받는다. */
export function listApplications(signal?: AbortSignal): Promise<ApplicationItem[]> {
  return apiRequest('/api/admin/applications', applicationListResponseSchema, { signal });
}

/** 관리 메뉴 배지에 쓰는 승인 대기 수. */
export async function getPendingCount(signal?: AbortSignal): Promise<number> {
  const { pendingCount } = await apiRequest('/api/admin/applications/pending-count', pendingCountResponseSchema, {
    signal,
  });
  return pendingCount;
}

/** 승인. mailSent가 false면 승인은 저장됐고 승인 메일만 보내지 못한 것이다. */
export function approveMember(memberId: string): Promise<ApproveMemberResponse> {
  return apiRequest(memberPath(memberId, 'approve'), approveMemberResponseSchema, { method: 'POST' });
}

export function rejectMember(memberId: string): Promise<MemberStatusChangeResponse> {
  return apiRequest(memberPath(memberId, 'reject'), memberStatusChangeResponseSchema, { method: 'POST' });
}

/** 승인 취소: 승인 동문을 승인 대기로 되돌린다. */
export function revokeApproval(memberId: string): Promise<MemberStatusChangeResponse> {
  return apiRequest(memberPath(memberId, 'revoke-approval'), memberStatusChangeResponseSchema, { method: 'POST' });
}

export function grantAdmin(memberId: string): Promise<AdminFlagChangeResponse> {
  return apiRequest(memberPath(memberId, 'grant-admin'), adminFlagChangeResponseSchema, { method: 'POST' });
}

export function revokeAdmin(memberId: string): Promise<AdminFlagChangeResponse> {
  return apiRequest(memberPath(memberId, 'revoke-admin'), adminFlagChangeResponseSchema, { method: 'POST' });
}
