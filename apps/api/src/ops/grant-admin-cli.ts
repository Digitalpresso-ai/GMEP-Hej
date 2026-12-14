import { isDomainError } from '@gmep-hej/core';
import { createContainer, loadEnvLocal } from '../container';
import { grantFirstAdmin } from './grant-first-admin';

// 사용법: pnpm admin:grant <이메일>          (DATABASE_URL을 환경변수나 저장소 루트의 .env.local에서 읽는다)
//         pnpm admin:grant:local <이메일>    (Supabase 로컬 스택의 DB에 실행한다)

async function main(argv: readonly string[]): Promise<number> {
  const [email, ...rest] = argv;
  if (!email || rest.length > 0) {
    console.error('사용법: pnpm admin:grant <가입한 이메일>');
    return 2;
  }

  loadEnvLocal();
  const { deps, connections } = createContainer();
  if (!connections.database) {
    console.error('DATABASE_URL이 없어 DB에 접속할 수 없습니다.');
    return 1;
  }

  try {
    const result = await grantFirstAdmin(deps, email);
    const changes = [result.approved && '승인', result.granted && '관리자 지정'].filter(Boolean);
    console.log(
      changes.length > 0
        ? `${changes.join(', ')}을(를) 마쳤습니다. 회원 ID: ${result.memberId}`
        : `이미 승인된 관리자입니다. 바꾼 것이 없습니다. 회원 ID: ${result.memberId}`,
    );
    return 0;
  } catch (error) {
    if (isDomainError(error)) {
      console.error(error.message);
      return 1;
    }
    // DB 오류 메시지에는 쿼리 값이 들어갈 수 있어 오류 종류만 출력한다.
    console.error(`DB 작업에 실패했습니다 (${error instanceof Error ? error.name : 'unknown'}).`);
    return 1;
  }
}

// postgres.js 연결이 열려 있어 프로세스가 끝나지 않으므로 결과 코드로 바로 종료한다.
process.exit(await main(process.argv.slice(2)));
