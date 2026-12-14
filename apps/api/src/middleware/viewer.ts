import { anonymousViewer, resolveViewer } from '@gmep-hej/core';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../app-env';
import type { AppDeps } from '../deps';
import { clearSessionCookie, encodeSession, readSessionCookie, writeSessionCookie } from './session-cookie';

/**
 * 세션 쿠키 → AuthGateway.verifySession → resolveViewer 순서로 viewer를 정해 컨텍스트에 넣는다.
 * 쿠키가 손상됐거나 세션이 무효면 쿠키를 삭제하고 비로그인으로 처리한다.
 * 인증 공급자 호출이 실패하면 오류를 그대로 발생시켜 500으로 응답한다(비로그인으로 바꾸면 로그인한 사용자가 쿠키를 잃는다).
 */
export function viewerMiddleware(deps: Pick<AppDeps, 'auth' | 'members' | 'config'>): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.set('viewer', anonymousViewer);
    c.set('memberStatus', null);
    c.set('session', null);

    const cookie = readSessionCookie(c, deps.config);
    if (cookie.kind === 'malformed') clearSessionCookie(c, deps.config);
    if (cookie.kind !== 'present') return next();

    const signedIn = await deps.auth.verifySession(cookie.session);
    if (signedIn === null) {
      clearSessionCookie(c, deps.config);
      return next();
    }
    if (encodeSession(signedIn.session) !== encodeSession(cookie.session)) {
      writeSessionCookie(c, deps.config, signedIn.session);
    }

    const resolved = await resolveViewer(signedIn.accountId, deps.members);
    c.set('viewer', resolved.viewer);
    c.set('memberStatus', resolved.memberStatus);
    c.set('session', signedIn.session);
    return next();
  };
}
