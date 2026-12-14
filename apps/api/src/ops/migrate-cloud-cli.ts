import { createDatabase, listPublicTableRowSecurity } from '@gmep-hej/infra';
import { checkRowSecurity, runMigration } from './apply-migration';
import { askCloudDatabase } from './cloud-database';
import { describeDatabaseFailure } from './database-url';
import { InputCancelled } from './terminal-input';

// 사용법: pnpm db:migrate:cloud
// 운영 DB(Supabase)에 migration을 적용하고 public 스키마의 모든 테이블에 RLS가 켜져 있는지 확인한다.
// 접속 주소는 터미널에서 입력받아 drizzle-kit 자식 프로세스의 MIGRATION_DATABASE_URL로만 넘긴다.

async function main(): Promise<number> {
  const asked = await askCloudDatabase({
    confirmTitle: '이 DB에 migration을 적용합니다.',
    localCommand: 'pnpm db:migrate:local',
    rejectTransactionPooler: true,
    guide: [
      '운영 DB(Supabase)에 migration을 적용합니다.',
      'Supabase의 Session pooler 주소(포트 5432)를 넣으세요. 대시보드의 Connect에서 복사해 [YOUR-PASSWORD] 자리에 DB 비밀번호를 넣습니다.',
    ],
  });
  if (!asked.ok) return asked.exitCode;
  const { url } = asked.target;

  // drizzle-kit은 접속 실패 원인을 출력하지 않으므로, 읽기 쿼리로 먼저 접속을 확인해 원인을 보여 준다.
  const db = createDatabase(url);
  try {
    await listPublicTableRowSecurity(db);
  } catch (error) {
    console.error(describeDatabaseFailure(error, url));
    return 1;
  }

  console.log('\nmigration을 적용합니다.');
  const code = await runMigration(url);
  if (code !== 0) {
    console.error(`migration 적용에 실패했습니다 (종료 코드 ${code}).`);
    return 1;
  }
  try {
    return await checkRowSecurity(db);
  } catch (error) {
    console.error(describeDatabaseFailure(error, url));
    return 1;
  }
}

try {
  // postgres.js 연결이 열려 있어 프로세스가 끝나지 않으므로 결과 코드로 바로 종료한다.
  process.exit(await main());
} catch (error) {
  console.error(error instanceof InputCancelled ? error.message : '입력을 읽지 못해 중단합니다.');
  process.exit(error instanceof InputCancelled ? 130 : 1);
}
