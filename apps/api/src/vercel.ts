import { getRequestListener } from '@hono/node-server';
import { createApp } from './app';
import { createContainer } from './container';

// Vercel 함수 진입 파일. scripts/build-vercel-output.mjs가 이 파일과 작업 공간 패키지의 TypeScript 소스를
// 한 파일로 묶어 Build Output API의 함수 폴더에 넣는다.
// Vercel에서는 환경변수가 프로젝트 설정에서 process.env로 들어오므로 .env.local을 읽지 않는다.

export function createVercelApp(env: NodeJS.ProcessEnv = process.env) {
  return createApp(createContainer(env).deps);
}

// 모듈을 불러올 때 한 번 만든다. Fluid compute가 인스턴스를 재사용하면 DB 연결도 요청 사이에 재사용된다.
export const app = createVercelApp();

// Build Output API의 Node.js 런처에는 (req, res) 형식의 처리 함수를 default로 넘긴다.
export default getRequestListener(app.fetch);
