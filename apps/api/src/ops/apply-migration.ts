import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { listPublicTableRowSecurity, type Database } from '@gmep-hej/infra';
import { redactConnectionSecrets } from './database-url';

// db:migrate:cloud가 쓰는 migration 실행과 RLS 확인. 접속 주소는 인자로만 받는다.

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));

/** 출력을 줄 단위로 모아 주소를 가린 뒤 내보낸다. 주소가 두 조각에 나뉘어 들어와도 가려지게 한다. */
function redactingWriter(target: NodeJS.WriteStream, url: string) {
  let pending = '';
  return {
    write(chunk: Buffer) {
      pending += chunk.toString('utf8');
      const end = pending.lastIndexOf('\n');
      if (end < 0) return;
      target.write(redactConnectionSecrets(pending.slice(0, end + 1), url));
      pending = pending.slice(end + 1);
    },
    flush() {
      if (pending !== '') target.write(`${redactConnectionSecrets(pending, url)}\n`);
      pending = '';
    },
  };
}

export function runMigration(url: string): Promise<number> {
  const env: NodeJS.ProcessEnv = { ...process.env, MIGRATION_DATABASE_URL: url };
  // drizzle.config.ts는 MIGRATION_DATABASE_URL이 없을 때만 DATABASE_URL을 읽는다. 셸에 남은 값이 쓰이지 않게 지운다.
  delete env.DATABASE_URL;
  const child = spawn('pnpm', ['--filter', '@gmep-hej/infra', 'run', 'db:migrate'], {
    cwd: repoRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const out = redactingWriter(process.stdout, url);
  const err = redactingWriter(process.stderr, url);
  child.stdout.on('data', (chunk: Buffer) => out.write(chunk));
  child.stderr.on('data', (chunk: Buffer) => err.write(chunk));
  return new Promise((resolve) => {
    child.on('error', () => resolve(1));
    child.on('close', (code) => {
      out.flush();
      err.flush();
      resolve(code ?? 1);
    });
  });
}

export async function checkRowSecurity(db: Database): Promise<number> {
  const tables = await listPublicTableRowSecurity(db);
  console.log('\npublic 스키마 테이블의 RLS:');
  for (const table of tables) console.log(`  ${table.enabled ? '켜짐' : '꺼짐'}  ${table.name}`);
  const disabled = tables.filter((table) => !table.enabled);
  if (tables.length === 0) {
    console.error('public 스키마에 테이블이 없습니다. migration이 적용되지 않았습니다.');
    return 1;
  }
  if (disabled.length > 0) {
    console.error(`RLS가 꺼진 테이블이 ${disabled.length}개 있습니다: ${disabled.map((table) => table.name).join(', ')}`);
    console.error('Supabase Data API로 이 테이블을 읽을 수 있습니다. RLS를 켜는 migration을 추가하세요.');
    return 1;
  }
  console.log(`테이블 ${tables.length}개 모두 RLS가 켜져 있습니다.`);
  return 0;
}
