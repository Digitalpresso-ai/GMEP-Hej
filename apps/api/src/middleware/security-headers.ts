import type { MiddlewareHandler } from 'hono';

// API 응답은 회원 정보가 들어 있으므로 공유 캐시와 브라우저 캐시에 저장하지 않는다.
export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('Cache-Control', 'no-store');
};
