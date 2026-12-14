import {
  memberListResponseSchema,
  memberProfileSchema,
  type MemberListResponse,
  type MemberProfile,
} from '@gmep-hej/contracts';
import { createListMembers, createViewMemberProfile } from '@gmep-hej/core';
import { toMemberCardResponse, toMemberProfileResponse } from './member-response';
import { memberIdParamsSchema } from './params';
import type { RouteModule } from './registrar';

export const memberRoutes: RouteModule = (r) => {
  // 명부 전체를 한 번에 돌려준다. 이름·기수 검색은 web이 받은 목록에서 거른다(유스케이스에 필터 입력이 없다).
  r.route({
    method: 'GET',
    path: '/members',
    action: 'member.list',
    response: memberListResponseSchema,
    handler: async ({ viewer, deps }): Promise<MemberListResponse> =>
      (await createListMembers(deps).execute(viewer)).map(toMemberCardResponse),
  });

  r.route({
    method: 'GET',
    path: '/members/:memberId',
    action: 'member.viewProfile',
    params: memberIdParamsSchema,
    response: memberProfileSchema,
    handler: async ({ viewer, deps, params }): Promise<MemberProfile> =>
      toMemberProfileResponse(await createViewMemberProfile(deps).execute(viewer, params)),
  });
};
