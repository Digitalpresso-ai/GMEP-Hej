import { cohortListResponseSchema, type CohortListResponse } from '@gmep-hej/contracts';
import { createListCohorts } from '@gmep-hej/core';
import type { RouteModule } from './registrar';

export const cohortRoutes: RouteModule = (r) => {
  // 가입 화면의 기수 선택지라서 비로그인도 조회한다.
  r.route({
    method: 'GET',
    path: '/cohorts',
    action: 'cohort.list',
    response: cohortListResponseSchema,
    handler: ({ viewer, deps }): Promise<CohortListResponse> => createListCohorts(deps).execute(viewer),
  });
};
