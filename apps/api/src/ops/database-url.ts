// 운영 DB 명령(db:migrate:cloud, admin:grant:cloud)이 터미널에서 받은 접속 주소를 다루는 함수.
// 접속 주소에는 DB 비밀번호가 들어 있으므로 화면에는 호스트와 DB 이름만 내보내고, 오류 문구에는 입력 값을 넣지 않는다.

export interface DatabaseTarget {
  /** 입력받은 그대로의 주소. 자식 프로세스 환경변수와 DB 드라이버에만 넘긴다. */
  readonly url: string;
  /** 화면에 표시하는 값 */
  readonly host: string;
  readonly database: string;
  readonly port: number;
}

export type ParsedDatabaseUrl = { readonly ok: true; readonly target: DatabaseTarget } | { readonly ok: false; readonly message: string };

const defaultPort = 5432;
/** Supabase transaction pooler 포트. migration은 prepared statement를 쓰므로 이 포트로는 적용하지 않는다. */
export const transactionPoolerPort = 6543;

const placeholderPassword = '[YOUR-PASSWORD]';

function fail(message: string): ParsedDatabaseUrl {
  return { ok: false, message };
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * 접속 주소를 해석한다. 실패 문구에는 입력 값을 넣지 않는다.
 * 예: 'postgresql://user:pw@db.example.test:5432/postgres' → host 'db.example.test', database 'postgres'
 */
export function parseDatabaseUrl(raw: string): ParsedDatabaseUrl {
  const text = raw.trim();
  if (text === '') return fail('접속 주소를 입력하지 않았습니다.');
  if (text.toUpperCase().includes(placeholderPassword)) {
    return fail(`주소의 ${placeholderPassword} 자리를 DB 비밀번호로 바꿔 넣으세요.`);
  }
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return fail('접속 주소 형식이 아닙니다. postgresql://로 시작하는 주소를 넣으세요.');
  }
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
    return fail('접속 주소 형식이 아닙니다. postgresql://로 시작하는 주소를 넣으세요.');
  }
  const host = url.hostname.replace(/^\[(.*)\]$/, '$1').toLowerCase();
  if (host === '') return fail('주소에 호스트가 없습니다.');
  if (url.username === '') return fail('주소에 DB 사용자 이름이 없습니다.');
  if (url.password === '') return fail('주소에 DB 비밀번호가 없습니다.');
  const database = safeDecode(url.pathname.replace(/^\//, ''));
  if (database === '' || database.includes('/')) return fail('주소 끝에 DB 이름이 없습니다. 예: .../postgres');
  const port = url.port === '' ? defaultPort : Number(url.port);
  return { ok: true, target: { url: text, host, database, port } };
}

/** 이 컴퓨터의 DB 주소인지. 로컬 DB에는 :local 명령을 쓴다. */
export function isLocalHost(host: string): boolean {
  const name = host.trim().toLowerCase().replace(/^\[(.*)\]$/, '$1');
  return (
    name === 'localhost' ||
    name.endsWith('.localhost') ||
    name === '::1' ||
    name === '0.0.0.0' ||
    /^127(\.\d{1,3}){3}$/.test(name)
  );
}

/** 확인 단계에서 다시 입력한 호스트 이름이 주소의 호스트와 같은지. 대소문자와 앞뒤 공백은 무시한다. */
export function confirmsHost(typed: string, target: DatabaseTarget): boolean {
  return typed.trim().toLowerCase() === target.host;
}

/** 화면에 표시하는 줄. 사용자 이름, 비밀번호, 포트는 넣지 않는다. */
export function describeTarget(target: DatabaseTarget): string[] {
  return [`  호스트: ${target.host}`, `  DB 이름: ${target.database}`];
}

const urlPattern = /postgres(?:ql)?:\/\/\S+/gi;
const mask = '***';

/**
 * 출력할 문구에서 접속 주소, 비밀번호, 사용자 이름을 가린다. 드라이버·drizzle-kit 출력을 화면에 옮기기 전에 쓴다.
 * 사용자 이름이 기본값 'postgres'이면 일반 문구('postgres driver' 등)까지 가려지므로 그대로 둔다.
 * Supabase pooler의 사용자 이름(postgres.<프로젝트 ID>)은 프로젝트를 가리키므로 가린다.
 */
export function redactConnectionSecrets(text: string, rawUrl: string): string {
  const secrets = new Set<string>();
  const add = (value: string | undefined) => {
    if (value) secrets.add(value);
  };
  const trimmed = rawUrl.trim();
  add(trimmed);
  try {
    const url = new URL(trimmed);
    add(url.href);
    for (const part of [url.password, url.username === 'postgres' ? '' : url.username]) {
      add(part);
      add(safeDecode(part));
      add(encodeURIComponent(safeDecode(part)));
    }
  } catch {
    // 주소로 해석되지 않으면 원문만 가린다.
  }
  let result = text;
  // 긴 값부터 바꿔, 짧은 값이 긴 값의 일부를 먼저 바꾸지 않게 한다.
  for (const secret of [...secrets].sort((a, b) => b.length - a.length)) result = result.split(secret).join(mask);
  return result.replace(urlPattern, `postgresql://${mask}`);
}

interface ErrorLike {
  readonly name?: unknown;
  readonly code?: unknown;
  readonly message?: unknown;
  readonly cause?: unknown;
  readonly query?: unknown;
}

const hints: Readonly<Record<string, string>> = {
  '28P01': 'DB 비밀번호가 맞지 않습니다.',
  '28000': 'DB 사용자 이름이나 접속 권한을 확인하세요.',
  '3D000': 'DB 이름이 없습니다.',
  ENOTFOUND: '호스트를 찾지 못했습니다. 주소를 다시 복사하세요.',
  ECONNREFUSED: '접속이 거부됐습니다. 포트를 확인하세요.',
  ETIMEDOUT: '접속 시간이 초과됐습니다. 네트워크를 확인하세요.',
  CONNECT_TIMEOUT: '접속 시간이 초과됐습니다. 네트워크를 확인하세요.',
};

/**
 * DB 작업 실패를 한 줄로 설명한다. 오류 종류·코드와, 쿼리 오류가 아닐 때만 가린 메시지를 넣는다.
 * drizzle 쿼리 오류의 메시지에는 쿼리 값(이메일 등)이 들어가므로 넣지 않는다.
 */
export function describeDatabaseFailure(error: unknown, rawUrl: string): string {
  let current: ErrorLike | undefined = typeof error === 'object' && error !== null ? (error as ErrorLike) : undefined;
  for (let depth = 0; current?.cause !== undefined && typeof current.cause === 'object' && current.cause !== null && depth < 3; depth++) {
    current = current.cause as ErrorLike;
  }
  if (current === undefined) return 'DB 작업에 실패했습니다.';
  const name = typeof current.name === 'string' ? current.name : 'Error';
  const code = typeof current.code === 'string' ? current.code : undefined;
  const parts = [code === undefined ? name : `${name} ${code}`];
  const hint = code === undefined ? undefined : hints[code];
  if (hint !== undefined) parts.push(hint);
  else if (typeof current.message === 'string' && current.query === undefined) parts.push(current.message);
  return redactConnectionSecrets(`DB 작업에 실패했습니다 (${parts.join(': ')})`, rawUrl);
}
