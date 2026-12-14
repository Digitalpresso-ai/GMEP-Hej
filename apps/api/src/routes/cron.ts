import { createHash, timingSafeEqual } from 'node:crypto';
import { healthResponseSchema } from '@gmep-hej/contracts';
import { anonymousViewer, createListCohorts, Unauthenticated } from '@gmep-hej/core';
import type { RouteModule } from './registrar';

/**
 * Authorization 헤더가 'Bearer <secret>'과 정확히 같은지 확인한다.
 * 두 값을 SHA-256으로 같은 길이로 만든 뒤 timingSafeEqual로 비교해, 응답 시간으로 값이나 길이가 드러나지 않게 한다.
 * secret이 없거나 비어 있으면 어떤 헤더도 통과하지 못한다.
 */
export function isAuthorizedCronRequest(authorization: string | undefined, secret: string | undefined): boolean {
  if (!secret) return false;
  const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();
  return timingSafeEqual(digest(authorization ?? ''), digest(`Bearer ${secret}`));
}

export const cronRoutes: RouteModule = (r) => {
  // Supabase 무료 플랜은 7일 동안 요청이 없으면 프로젝트를 정지한다. Vercel cron이 하루 1회 호출한다.
  r.publicRoute({
    method: 'GET',
    path: '/cron/keepalive',
    reason: 'Vercel cron 전용. 세션 대신 CRON_SECRET 확인. 응답에 데이터를 넣지 않는다.',
    requiresSecret: 'CRON_SECRET',
    response: healthResponseSchema,
    handler: async ({ deps, hono }) => {
      if (!isAuthorizedCronRequest(hono.req.header('authorization'), deps.config.cronSecret)) {
        throw new Unauthenticated();
      }
      // 실제 테이블을 읽어야 DB 활동으로 기록된다. 결과는 응답에 넣지 않는다.
      await createListCohorts(deps).execute(anonymousViewer);
      return { status: 'ok' as const };
    },
  });
};
