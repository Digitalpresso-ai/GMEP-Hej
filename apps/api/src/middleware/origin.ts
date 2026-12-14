import { Forbidden } from '@gmep-hej/core';
import type { MiddlewareHandler } from 'hono';
import type { AppConfig } from '../deps';

const mutatingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * 변경 요청은 Origin이 서비스 주소와 정확히 같을 때만 통과시킨다. Origin이 없는 변경 요청도 거부한다.
 * 브라우저는 fetch의 변경 요청과 교차 사이트 요청에 Origin을 붙이므로 우리 web은 항상 통과한다.
 * Origin을 보내지 않는 오래된 브라우저의 교차 사이트 폼 전송까지 막고, 브라우저가 아닌 클라이언트는 필요하지 않다.
 */
export function originCheck(config: Pick<AppConfig, 'appOrigin'>): MiddlewareHandler {
  return async (c, next) => {
    if (mutatingMethods.has(c.req.method) && c.req.header('origin') !== config.appOrigin) {
      throw new Forbidden('허용되지 않은 출처의 요청입니다.');
    }
    return next();
  };
}
