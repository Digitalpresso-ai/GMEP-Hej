import { serve } from '@hono/node-server';
import { createApp } from './app';
import { createContainer, loadEnvLocal } from './container';

// 로컬 실행용 진입 파일. 배포 진입 파일은 Vercel 설정과 함께 추가한다.
// 저장소 루트의 .env.local을 읽는다. 이미 설정된 환경변수는 덮어쓰지 않는다.
loadEnvLocal();
const { port, deps, connections } = createContainer();

const connected = (value: boolean) => (value ? '연결' : '연결 안 함');
console.log(
  `DB: ${connected(connections.database)}, Supabase: ${connected(connections.supabase)}, 메일: ${connections.mail ?? '연결 안 함'}`,
);

serve({ fetch: createApp(deps).fetch, port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
