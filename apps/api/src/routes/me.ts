import { meResponseSchema, type MeResponse } from '@gmep-hej/contracts';
import type { RouteModule } from './registrar';

// 다음 단계에서 core의 내 상태 조회 유스케이스(createViewMe)로 바꿀 수 있다. 응답 모양은 같다.
export const meRoutes: RouteModule = (r) => {
  r.route({
    method: 'GET',
    path: '/me',
    action: 'auth.viewMe',
    response: meResponseSchema,
    handler: async ({ viewer, memberStatus, deps }): Promise<MeResponse> => {
      if (viewer.memberId === null) return { role: 'anon' };
      const member = await deps.members.findById(viewer.memberId);
      return {
        role: viewer.role,
        memberId: viewer.memberId,
        status: memberStatus ?? undefined,
        name: member?.name,
      };
    },
  });
};
