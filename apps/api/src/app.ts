import { Hono } from 'hono';
import { createHealthRoutes } from './routes/health';

// 저장소·포트 구현 객체. 운영은 container.ts가 만든 구현을, 테스트는 인메모리 구현을 전달한다.
// 다음 단계에서 core의 저장소 인터페이스와 포트 타입으로 필드를 추가한다.
export type AppDeps = Record<string, never>;

export function createApp(_deps: AppDeps) {
  return new Hono().basePath('/api').route('/', createHealthRoutes());
}

export type App = ReturnType<typeof createApp>;
