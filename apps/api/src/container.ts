import type { AppDeps } from './app';

// 환경변수는 이 파일에서만 읽는다.
export function createContainer(env: NodeJS.ProcessEnv = process.env) {
  const deps: AppDeps = {};
  return {
    port: Number(env.PORT ?? 8787),
    deps,
  };
}
