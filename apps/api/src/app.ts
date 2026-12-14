import { Hono } from 'hono';
import type { AppDeps } from './deps';
import { createHealthRoutes } from './routes/health';

export type { AppConfig, AppDeps, AppLogger } from './deps';

// 저장소·포트 구현 객체를 받는다. 운영은 container.ts가 만든 구현을, 테스트는 인메모리 구현을 전달한다.
export function createApp(_deps: AppDeps) {
  return new Hono().basePath('/api').route('/', createHealthRoutes());
}

export type App = ReturnType<typeof createApp>;
