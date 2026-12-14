import { createContainer, loadEnvLocal } from '../container';
import { readEmailArgument, runGrantFirstAdmin } from './grant-admin-command';

// 사용법: pnpm admin:grant <이메일>          (DATABASE_URL을 환경변수나 저장소 루트의 .env.local에서 읽는다)
//         pnpm admin:grant:local <이메일>    (Supabase 로컬 스택의 DB에 실행한다)
//         pnpm admin:grant:cloud <이메일>    (운영 DB. 접속 주소를 터미널에서 입력받는다. grant-admin-cloud-cli.ts)

async function main(argv: readonly string[]): Promise<number> {
  const email = readEmailArgument(argv, 'pnpm admin:grant');
  if (email === null) return 2;

  loadEnvLocal();
  const { deps, connections } = createContainer();
  if (!connections.database) {
    console.error('DATABASE_URL이 없어 DB에 접속할 수 없습니다.');
    return 1;
  }
  return runGrantFirstAdmin(deps, email);
}

// postgres.js 연결이 열려 있어 프로세스가 끝나지 않으므로 결과 코드로 바로 종료한다.
process.exit(await main(process.argv.slice(2)));
