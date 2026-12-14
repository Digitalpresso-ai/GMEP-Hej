import type { AppConfig, AppDeps } from './deps';
import { defaultSessionMaxAgeSeconds } from './deps';

// 환경변수는 이 파일에서만 읽는다.

const defaultAppOrigin = 'http://localhost:5173';

export function readConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const appOrigin = new URL(env.APP_ORIGIN ?? defaultAppOrigin).origin;
  // 지정하지 않으면 서비스 주소가 https일 때만 Secure를 붙인다. 로컬 http 개발에서 쿠키가 저장되게 한다.
  const cookieSecure =
    env.COOKIE_SECURE === undefined ? appOrigin.startsWith('https://') : env.COOKIE_SECURE !== 'false';
  const maxAge = env.SESSION_MAX_AGE_SECONDS === undefined ? NaN : Number(env.SESSION_MAX_AGE_SECONDS);
  return {
    appOrigin,
    cookieSecure,
    sessionMaxAgeSeconds: Number.isInteger(maxAge) && maxAge > 0 ? maxAge : defaultSessionMaxAgeSeconds,
  };
}

/**
 * 운영용 저장소·포트 구현은 다음 단계에서 infra로 연결한다.
 * 그전까지는 호출하면 오류를 발생시키는 객체를 넣어, 저장소가 필요 없는 경로(health, 쿠키 없는 /me)만 동작한다.
 */
function notConnected<T extends object>(name: string): T {
  return new Proxy({} as T, {
    get(_target, property) {
      if (property === 'then') return undefined;
      return () => {
        throw new Error(`${name} 구현이 아직 연결되지 않았습니다 (${String(property)}).`);
      };
    },
  });
}

export function createContainer(env: NodeJS.ProcessEnv = process.env) {
  const deps: AppDeps = {
    members: notConnected('members'),
    cohorts: notConnected('cohorts'),
    auth: notConnected('auth'),
    storage: notConnected('storage'),
    mailer: notConnected('mailer'),
    clock: { now: () => new Date() },
    ids: { next: () => crypto.randomUUID() },
    unitOfWork: notConnected('unitOfWork'),
    config: readConfig(env),
  };
  return {
    port: Number(env.PORT ?? 8787),
    deps,
  };
}
