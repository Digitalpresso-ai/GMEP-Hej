import { createDatabase, DrizzleUnitOfWork } from '@gmep-hej/infra';
import { askCloudDatabase } from './cloud-database';
import { describeDatabaseFailure } from './database-url';
import { readEmailArgument, runGrantFirstAdmin } from './grant-admin-command';
import { InputCancelled } from './terminal-input';

// 사용법: pnpm admin:grant:cloud <가입한 이메일>
// 운영 DB에서 가입한 계정을 승인하고 첫 관리자로 지정한다. 동작은 admin:grant와 같다.
// 접속 주소는 터미널에서 입력받는다. 환경변수와 .env.local은 읽지 않는다.

async function main(argv: readonly string[]): Promise<number> {
  const email = readEmailArgument(argv, 'pnpm admin:grant:cloud');
  if (email === null) return 2;

  const asked = await askCloudDatabase({
    confirmTitle: '이 DB에서 가입한 계정을 첫 관리자로 지정합니다.',
    localCommand: 'pnpm admin:grant:local',
    guide: [
      '운영 DB(Supabase)에서 가입한 계정을 승인하고 관리자로 지정합니다.',
      'Supabase 대시보드의 Connect에서 접속 주소를 복사해 [YOUR-PASSWORD] 자리에 DB 비밀번호를 넣어 붙여 넣으세요.',
    ],
  });
  if (!asked.ok) return asked.exitCode;

  const { url } = asked.target;
  // postgres.js는 첫 쿼리 때 접속한다. 주소 해석 오류도 주소를 가려서 출력한다.
  try {
    const db = createDatabase(url);
    return await runGrantFirstAdmin(
      { unitOfWork: new DrizzleUnitOfWork(db), clock: { now: () => new Date() } },
      email,
      (error) => describeDatabaseFailure(error, url),
    );
  } catch (error) {
    console.error(describeDatabaseFailure(error, url));
    return 1;
  }
}

try {
  // postgres.js 연결이 열려 있어 프로세스가 끝나지 않으므로 결과 코드로 바로 종료한다.
  process.exit(await main(process.argv.slice(2)));
} catch (error) {
  console.error(error instanceof InputCancelled ? error.message : '입력을 읽지 못해 중단합니다.');
  process.exit(error instanceof InputCancelled ? 130 : 1);
}
