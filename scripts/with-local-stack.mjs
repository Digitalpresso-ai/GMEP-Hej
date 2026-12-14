#!/usr/bin/env node
// 사용법: node scripts/with-local-stack.mjs <명령> [인자...]
// Supabase 로컬 스택의 접속 값을 환경변수로 넣고 명령을 실행한다.
// 셸에 클라우드 접속 값이 있어도 로컬 명령이 클라우드 DB에 닿지 않도록 같은 이름의 변수를 덮어쓴다.
// 값은 실행할 때마다 `supabase status -o env`에서 읽고 파일이나 화면에 남기지 않는다.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { forwardSignals, spawnCommand } from './process-tree.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const supabaseBin = fileURLToPath(new URL('../node_modules/.bin/supabase', import.meta.url));

/** 앱 환경변수 이름 → `supabase status -o env`의 변수 이름 */
export const stackVariables = {
  DATABASE_URL: 'DB_URL',
  // drizzle.config.ts는 MIGRATION_DATABASE_URL을 DATABASE_URL보다 먼저 읽는다.
  MIGRATION_DATABASE_URL: 'DB_URL',
  SUPABASE_URL: 'API_URL',
  SUPABASE_PUBLISHABLE_KEY: 'PUBLISHABLE_KEY',
  SUPABASE_SECRET_KEY: 'SECRET_KEY',
};

/** `KEY="value"` 줄들을 객체로 바꾼다. */
export function parseStatusEnv(text) {
  const values = {};
  for (const line of text.split('\n')) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!match) continue;
    let value = match[2];
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    values[match[1]] = value;
  }
  return values;
}

/** env에 로컬 스택의 접속 값을 넣은 새 객체 */
export function withStackEnv(env = process.env) {
  let output;
  try {
    output = execFileSync(supabaseBin, ['status', '-o', 'env'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    throw new Error('Supabase 로컬 스택의 접속 값을 읽지 못했습니다. pnpm stack:start로 스택을 먼저 시작하세요.');
  }
  const status = parseStatusEnv(output);
  const filled = { ...env };
  for (const name of Object.keys(stackVariables)) {
    const value = status[stackVariables[name]];
    if (!value) throw new Error(`로컬 스택 상태에 ${stackVariables[name]} 값이 없습니다.`);
    filled[name] = value;
  }
  return filled;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (!command) {
    console.error('사용법: node scripts/with-local-stack.mjs <명령> [인자...]');
    process.exit(2);
  }
  let env;
  try {
    env = withStackEnv();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  const child = spawnCommand(command, args, { cwd: process.cwd(), env });
  forwardSignals([child]);
  child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
}
