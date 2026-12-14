import { Hono } from 'hono';
import type { AppEnv } from './app-env';
import type { AppDeps } from './deps';
import { createErrorHandler, notFoundHandler } from './middleware/errors';
import { originCheck } from './middleware/origin';
import { securityHeaders } from './middleware/security-headers';
import { viewerMiddleware } from './middleware/viewer';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { bylawsDuesRoutes } from './routes/bylaws-dues';
import { cohortRoutes } from './routes/cohorts';
import { cronRoutes } from './routes/cron';
import { healthRoutes } from './routes/health';
import { meRoutes } from './routes/me';
import { memberRoutes } from './routes/members';
import { newsCoupRoutes } from './routes/news-coup';
import { photoRoutes } from './routes/photos';
import { createRegistrar, type RouteDeclaration, type RouteModule } from './routes/registrar';

export type { AppConfig, AppDeps, AppLogger } from './deps';

/** 라우트 파일을 추가하면 이 목록에 넣는다. 역할 표 테스트가 자동으로 포함한다. */
const routeModules: readonly RouteModule[] = [
  healthRoutes,
  cronRoutes,
  authRoutes,
  cohortRoutes,
  meRoutes,
  memberRoutes,
  adminRoutes,
  // 영역별 라우트 모듈
  newsCoupRoutes,
  photoRoutes,
  bylawsDuesRoutes,
];

export interface Api {
  readonly app: Hono<AppEnv>;
  /** 등록된 라우트의 메서드, 경로, 접근 선언 */
  readonly routes: readonly RouteDeclaration[];
}

// 저장소·포트 구현 객체를 받는다. 운영은 container.ts가 만든 구현을, 테스트는 인메모리 구현을 전달한다.
export function createApi(deps: AppDeps, modules: readonly RouteModule[] = routeModules): Api {
  // onError·notFound는 basePath 전에 지정해야 basePath가 만든 앱에도 적용된다.
  const app = new Hono<AppEnv>().onError(createErrorHandler(deps.logger)).notFound(notFoundHandler);
  app.use('*', securityHeaders);

  const api = app.basePath('/api');
  api.use('*', originCheck(deps.config));
  api.use('*', viewerMiddleware(deps));

  const { registrar, declarations } = createRegistrar(api, deps);
  for (const register of modules) register(registrar);

  return { app, routes: declarations };
}

export function createApp(deps: AppDeps): Hono<AppEnv> {
  return createApi(deps).app;
}

export type App = ReturnType<typeof createApp>;
