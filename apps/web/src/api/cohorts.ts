import { cohortListResponseSchema, type Cohort } from '@gmep-hej/contracts';
import { apiRequest } from './client';

/** 기수 선택지. 관리자가 정한 순서(sortOrder)로 정렬해 돌려준다. */
export async function listCohorts(signal?: AbortSignal): Promise<Cohort[]> {
  const cohorts = await apiRequest('/api/cohorts', cohortListResponseSchema, { signal });
  return [...cohorts].sort((a, b) => a.sortOrder - b.sortOrder);
}
