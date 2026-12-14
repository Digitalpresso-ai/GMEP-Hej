import { memberListResponseSchema, memberProfileSchema, type MemberCard, type MemberProfile } from '@gmep-hej/contracts';
import { apiRequest } from './client';

/** 승인 동문 명부(카드). 승인 동문·관리자만 조회할 수 있다. 검색·기수 필터는 화면에서 한다. */
export function listMembers(signal?: AbortSignal): Promise<MemberCard[]> {
  return apiRequest('/api/members', memberListResponseSchema, { signal });
}

/** 동문 한 명의 프로필 상세(연락처 포함). */
export function getMemberProfile(memberId: string, signal?: AbortSignal): Promise<MemberProfile> {
  return apiRequest(`/api/members/${encodeURIComponent(memberId)}`, memberProfileSchema, { signal });
}
