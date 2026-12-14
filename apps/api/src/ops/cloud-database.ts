import {
  confirmsHost,
  describeTarget,
  isLocalHost,
  parseDatabaseUrl,
  transactionPoolerPort,
  type DatabaseTarget,
} from './database-url';
import { isInteractiveTerminal, readHiddenLine, readVisibleLine } from './terminal-input';

export interface AskCloudDatabaseOptions {
  /** 호스트와 DB 이름 위에 보여 줄 확인 문구. 예: '이 DB에 migration을 적용합니다.' */
  readonly confirmTitle: string;
  /** 로컬 주소를 넣었을 때 안내하는 명령. 예: 'pnpm db:migrate:local' */
  readonly localCommand: string;
  /** 주소 입력 전에 보여 줄 안내 */
  readonly guide: readonly string[];
  /** true면 transaction pooler 포트(6543) 주소를 거부한다. */
  readonly rejectTransactionPooler?: boolean;
}

export type AskResult = { readonly ok: true; readonly target: DatabaseTarget } | { readonly ok: false; readonly exitCode: number };

/**
 * 터미널에서 운영 DB 접속 주소를 화면에 표시하지 않고 받은 뒤, 호스트와 DB 이름을 보여 주고 호스트 이름을 다시 입력받아 확인한다.
 * 환경변수와 명령줄 인자로는 주소를 받지 않는다. 표준 입력이 터미널이 아니면 거부한다.
 */
export async function askCloudDatabase(options: AskCloudDatabaseOptions): Promise<AskResult> {
  if (!isInteractiveTerminal()) {
    console.error('이 명령은 터미널에서 직접 실행해야 합니다.');
    console.error('DB 접속 주소에는 비밀번호가 들어 있어 파이프·파일·명령줄 인자·환경변수로 받지 않고 터미널 입력으로만 받습니다.');
    return { ok: false, exitCode: 2 };
  }

  for (const line of options.guide) console.log(line);
  const raw = await readHiddenLine('접속 주소(입력한 글자는 표시되지 않습니다): ');
  const parsed = parseDatabaseUrl(raw);
  if (!parsed.ok) {
    console.error(parsed.message);
    return { ok: false, exitCode: 1 };
  }
  const { target } = parsed;
  if (isLocalHost(target.host)) {
    console.error(`로컬 DB 주소입니다. 로컬 DB에는 다음 명령을 쓰세요: ${options.localCommand}`);
    return { ok: false, exitCode: 1 };
  }
  if (options.rejectTransactionPooler && target.port === transactionPoolerPort) {
    console.error(
      `포트 ${transactionPoolerPort}은 Transaction pooler 주소입니다. migration은 Session pooler 주소(포트 5432)로 적용합니다.`,
    );
    return { ok: false, exitCode: 1 };
  }

  console.log(`\n${options.confirmTitle}`);
  for (const line of describeTarget(target)) console.log(line);
  const typed = await readVisibleLine('계속하려면 위 호스트 이름을 다시 입력하세요: ');
  if (!confirmsHost(typed, target)) {
    console.error('호스트 이름이 달라 중단합니다. 아무것도 바꾸지 않았습니다.');
    return { ok: false, exitCode: 1 };
  }
  return { ok: true, target };
}
