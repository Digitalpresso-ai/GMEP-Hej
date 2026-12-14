import { healthResponseSchema } from '@gmep-hej/contracts';
import type { RouteModule } from './registrar';

export const healthRoutes: RouteModule = (r) => {
  r.publicRoute({
    method: 'GET',
    path: '/health',
    reason: '배포 상태 확인용. 회원 정보를 다루지 않는다.',
    response: healthResponseSchema,
    handler: () => ({ status: 'ok' as const }),
  });
};
