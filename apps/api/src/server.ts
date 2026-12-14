import { serve } from '@hono/node-server';
import { createApp } from './app';
import { createContainer } from './container';

// 로컬 실행용 진입 파일. 배포 진입 파일은 Vercel 설정과 함께 추가한다.
const { port, deps } = createContainer();

serve({ fetch: createApp(deps).fetch, port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
