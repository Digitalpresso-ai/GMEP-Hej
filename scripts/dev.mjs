#!/usr/bin/env node
// 사용법: node scripts/dev.mjs [--web-port 5173] [--api-port 8787]
// 포트는 인자, 환경변수 WEB_PORT·API_PORT 순서로 정한다. api 포트를 정하지 않으면 비어 있는 포트를 고른다.
// web(Vite)은 127.0.0.1의 web 포트에서만 실행하고(포트가 사용 중이면 실패), /api 요청을 api 포트로 전달한다.
// 한쪽이 끝나면 다른 쪽도 종료하고, 종료 신호를 받으면 두 프로세스 그룹을 모두 종료한다.
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { forwardSignals, spawnCommand, stopAll } from './process-tree.mjs';

const apiDir = fileURLToPath(new URL('../apps/api', import.meta.url));
const webDir = fileURLToPath(new URL('../apps/web', import.meta.url));

function readPort(value, name) {
  if (value === undefined || value === '') return undefined;
  const port = Number(value);
  if (!Number.isInteger(port) || port <= 0 || port >= 65536) {
    console.error(`${name} 값이 포트 번호가 아닙니다.`);
    process.exit(2);
  }
  return port;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

const { values } = parseArgs({
  options: { 'web-port': { type: 'string' }, 'api-port': { type: 'string' } },
  strict: true,
});

const webPort = readPort(values['web-port'] ?? process.env.WEB_PORT, '--web-port') ?? 5173;
const apiPort = readPort(values['api-port'] ?? process.env.API_PORT, '--api-port') ?? (await freePort());
if (webPort === apiPort) {
  console.error('web 포트와 api 포트가 같습니다.');
  process.exit(2);
}

// 변경 요청의 Origin 검사와 메일 링크가 실제 web 주소와 맞도록, 지정하지 않았으면 web 주소로 채운다.
const appOrigin = process.env.APP_ORIGIN?.trim() || `http://127.0.0.1:${webPort}`;
const env = { ...process.env, APP_ORIGIN: appOrigin };

console.log(`web: http://127.0.0.1:${webPort}  api: http://127.0.0.1:${apiPort}  APP_ORIGIN: ${appOrigin}`);

// tsx watch는 서버 프로세스가 죽어도 감시 프로세스가 남아 종료를 알 수 없으므로 감시 없이 실행한다.
const api = spawnCommand(join(apiDir, 'node_modules/.bin/tsx'), ['src/server.ts'], {
  cwd: apiDir,
  env: { ...env, PORT: String(apiPort) },
  name: 'api',
});
// Vite 8은 같은 프로젝트의 dev 서버가 이미 있으면 시작을 거부한다. 확인용 서버를 다른 포트에 함께 띄울 수 있게 잠금을 건너뛴다.
// 같은 포트의 중복 실행은 --strictPort가 막는다.
const web = spawnCommand(
  join(webDir, 'node_modules/.bin/vite'),
  ['--host', '127.0.0.1', '--port', String(webPort), '--strictPort', '--bypass-lock'],
  { cwd: webDir, env: { ...env, API_PORT: String(apiPort) }, name: 'web' },
);

const children = [api, web];
const stoppingBySignal = forwardSignals(children);
let ending = false;

for (const child of children) {
  child.on('exit', (code, signal) => {
    if (stoppingBySignal() || ending) return;
    ending = true;
    console.error(`${child.label}이(가) 끝나 나머지 프로세스도 종료합니다 (code=${code ?? '-'}, signal=${signal ?? '-'}).`);
    void stopAll(children).then(() => process.exit(code === 0 ? 1 : (code ?? 1)));
  });
}
