// Vercel 빌드 명령(vercel.json의 buildCommand). Build Output API 형식으로 .vercel/output을 만든다.
//   static/                 apps/web의 Vite 빌드 결과
//   functions/api.func/     Hono 앱(apps/api/src/vercel.ts)을 묶은 ESM 파일 하나와 함수 설정
//   config.json             라우팅, 보안 헤더, cron
// 로컬 확인용으로 --out <폴더>를 주면 그 폴더에 만든다.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildConfig, functionConfig, functionName, storageOriginFrom } from './vercel-output-config.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

function readOutDir(argv) {
  const index = argv.indexOf('--out');
  if (index === -1) return join(repoRoot, '.vercel', 'output');
  const value = argv[index + 1];
  if (!value) throw new Error('--out 다음에 폴더를 적습니다.');
  return resolve(value);
}

function run(command, args, env = process.env) {
  console.log(`> ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, { cwd: repoRoot, stdio: 'inherit', env });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} 실패 (종료 코드 ${result.status})`);
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

const outDir = readOutDir(process.argv.slice(2));
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

// 1. web 정적 파일
run('pnpm', ['--filter', '@gmep-hej/web', 'run', 'build']);
const webDist = join(repoRoot, 'apps', 'web', 'dist');
if (!existsSync(join(webDist, 'index.html'))) throw new Error('apps/web/dist/index.html이 없습니다.');
cpSync(webDist, join(outDir, 'static'), { recursive: true });

// 2. API 함수. vite는 apps/web의 의존성이므로 그 패키지에서 실행한다.
const functionDir = join(outDir, 'functions', `${functionName}.func`);
run(
  'pnpm',
  ['--filter', '@gmep-hej/web', 'exec', 'vite', 'build', '--config', join(repoRoot, 'scripts', 'vite.vercel-function.config.mjs')],
  { ...process.env, VERCEL_FUNCTION_OUT_DIR: functionDir },
);
if (!existsSync(join(functionDir, 'index.mjs'))) throw new Error('함수 번들 index.mjs가 없습니다.');
writeJson(join(functionDir, 'package.json'), { type: 'module' });
writeJson(join(functionDir, '.vc-config.json'), functionConfig());

// 3. 라우팅·헤더·cron
if (storageOriginFrom(process.env) === null) {
  console.warn('SUPABASE_URL이 없거나 https 주소가 아니어서 CSP에 Storage 출처를 넣지 않습니다. 사진이 표시되지 않습니다.');
}
writeJson(join(outDir, 'config.json'), buildConfig(process.env));

console.log(`Build Output 생성: ${outDir}`);
