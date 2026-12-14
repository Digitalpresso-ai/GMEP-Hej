import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import {
  createDatabase,
  createDrizzleRepositories,
  createSmtpMailer,
  createSupabaseAuthGateway,
  createSupabaseFileStorage,
  DrizzleUnitOfWork,
  isMailTransportKind,
  mailTransportKinds,
  type MailTransportKind,
  type SmtpMailerConfig,
  type SupabaseConnectionConfig,
} from '@gmep-hej/infra';
import type { TransactionRepositories } from '@gmep-hej/core';
import type { AppConfig, AppDeps } from './deps';
import { defaultSessionMaxAgeSeconds } from './deps';

// 환경변수는 이 파일에서만 읽는다.

const defaultAppOrigin = 'http://localhost:5173';

// .env.example을 복사한 .env.local처럼 값이 비어 있는 변수는 없는 것으로 본다.
function readText(env: NodeJS.ProcessEnv, name: string): string | undefined {
  return env[name]?.trim() || undefined;
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const appOrigin = new URL(readText(env, 'APP_ORIGIN') ?? defaultAppOrigin).origin;
  // 지정하지 않으면 서비스 주소가 https일 때만 Secure를 붙인다. 로컬 http 개발에서 쿠키가 저장되게 한다.
  const cookieSecureText = readText(env, 'COOKIE_SECURE');
  const cookieSecure = cookieSecureText === undefined ? appOrigin.startsWith('https://') : cookieSecureText !== 'false';
  const maxAgeText = readText(env, 'SESSION_MAX_AGE_SECONDS');
  const maxAge = maxAgeText === undefined ? NaN : Number(maxAgeText);
  const cronSecret = readText(env, 'CRON_SECRET');
  return {
    appOrigin,
    cookieSecure,
    sessionMaxAgeSeconds: Number.isInteger(maxAge) && maxAge > 0 ? maxAge : defaultSessionMaxAgeSeconds,
    ...(cronSecret === undefined ? {} : { cronSecret }),
  };
}

/** 저장소 루트의 .env.local. 이 파일(apps/api/src) 기준 상대 경로로 찾는다. */
export const envLocalPath = fileURLToPath(new URL('../../../.env.local', import.meta.url));

/**
 * .env.local이 있으면 읽어 env에 없는 변수만 채운다. 이미 있는 값(셸이나 devharness가 준 값)은 덮어쓰지 않는다.
 * process.loadEnvFile과 같은 규칙이고, 테스트에서 env 객체를 넘길 수 있게 parseEnv로 읽는다.
 * 로컬 실행 진입 파일(server.ts)만 호출한다. 테스트와 createContainer는 파일을 읽지 않는다.
 */
export function loadEnvLocal(env: NodeJS.ProcessEnv = process.env, path: string = envLocalPath): boolean {
  if (!existsSync(path)) return false;
  for (const [key, value] of Object.entries(parseEnv(readFileSync(path, 'utf8')))) {
    if (env[key] === undefined) env[key] = value;
  }
  return true;
}

/**
 * 환경변수가 없는 외부 시스템 자리에 넣는다. 호출하면 오류를 발생시켜, 저장소가 필요 없는 경로
 * (health, 쿠키 없는 /me)는 비밀값 없이도 동작한다.
 */
function notConnected<T extends object>(name: string): T {
  return new Proxy({} as T, {
    get(_target, property) {
      if (property === 'then') return undefined;
      return () => {
        throw new Error(`${name} 구현이 아직 연결되지 않았습니다 (${String(property)}).`);
      };
    },
  });
}

/** 어떤 외부 시스템을 실제 구현으로 연결했는지. 서버 시작 로그와 테스트에 쓴다. */
export interface Connections {
  readonly database: boolean;
  readonly supabase: boolean;
  /** 연결하지 못했으면 null */
  readonly mail: MailTransportKind | null;
}

export interface ContainerOptions {
  /** 설정이 빠졌거나 잘못됐을 때 알린다. 생략하면 console.warn. 값(비밀값)은 넣지 않고 변수 이름만 넣는다. */
  readonly warn?: (message: string) => void;
  /** Supabase 호출에 쓸 fetch. 생략하면 전역 fetch */
  readonly fetch?: typeof fetch;
}

type Warn = (message: string) => void;

/** 이름 목록 중 값이 비어 있는 것 */
function missing(env: NodeJS.ProcessEnv, names: readonly string[]): string[] {
  return names.filter((name) => !env[name]?.trim());
}

function readPort(env: NodeJS.ProcessEnv, name: string, warn: Warn): number | undefined {
  const raw = readText(env, name);
  if (raw === undefined) return undefined;
  const port = Number(raw);
  if (Number.isInteger(port) && port > 0 && port < 65536) return port;
  warn(`${name} 값이 포트 번호가 아니어서 기본 포트를 씁니다.`);
  return undefined;
}

type DatabaseDeps = TransactionRepositories & Pick<AppDeps, 'unitOfWork'>;

/** createDrizzleRepositories와 같은 키. DB를 연결하지 않았을 때 모두 notConnected로 채운다. */
const repositoryNames = [
  'members',
  'cohorts',
  'news',
  'coups',
  'coupInterests',
  'photos',
  'bylaws',
  'dues',
] as const satisfies readonly (keyof TransactionRepositories)[];

// 목록에서 저장소가 빠지면 타입 검사가 실패한다.
type MissingRepository = Exclude<keyof TransactionRepositories, (typeof repositoryNames)[number]>;
const noMissingRepository: [MissingRepository] extends [never] ? true : never = true;
void noMissingRepository;

function notConnectedRepositories(): TransactionRepositories {
  return Object.fromEntries(repositoryNames.map((name) => [name, notConnected(name)])) as unknown as TransactionRepositories;
}

function connectDatabase(env: NodeJS.ProcessEnv, warn: Warn): DatabaseDeps | null {
  const url = readText(env, 'DATABASE_URL');
  if (url === undefined) return null;
  try {
    if (!['postgres:', 'postgresql:'].includes(new URL(url).protocol)) throw new Error('not a postgres url');
    // postgres.js는 첫 쿼리 때 접속한다. 여기서는 네트워크를 쓰지 않는다.
    const db = createDatabase(url);
    return { ...createDrizzleRepositories(db), unitOfWork: new DrizzleUnitOfWork(db) };
  } catch {
    // 접속 문자열에는 비밀번호가 들어 있으므로 값과 원래 오류 메시지를 기록하지 않는다.
    warn('DATABASE_URL을 해석하지 못해 DB를 연결하지 않습니다.');
    return null;
  }
}

const supabaseNames = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY'] as const;

function connectSupabase(
  env: NodeJS.ProcessEnv,
  config: AppConfig,
  options: ContainerOptions,
  warn: Warn,
): Pick<AppDeps, 'auth' | 'storage'> | null {
  const absent = missing(env, supabaseNames);
  if (absent.length === supabaseNames.length) return null;
  if (absent.length > 0) {
    warn(`${absent.join(', ')}이(가) 없어 Supabase Auth·Storage를 연결하지 않습니다.`);
    return null;
  }
  const connection: SupabaseConnectionConfig = {
    url: readText(env, 'SUPABASE_URL')!,
    publishableKey: readText(env, 'SUPABASE_PUBLISHABLE_KEY')!,
    secretKey: readText(env, 'SUPABASE_SECRET_KEY')!,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  };
  const bucket = readText(env, 'SUPABASE_STORAGE_BUCKET');
  try {
    return {
      auth: createSupabaseAuthGateway({ ...connection, appOrigin: config.appOrigin }),
      storage: createSupabaseFileStorage({ ...connection, ...(bucket ? { bucket } : {}) }),
    };
  } catch {
    warn('SUPABASE_URL을 해석하지 못해 Supabase Auth·Storage를 연결하지 않습니다.');
    return null;
  }
}

/**
 * 메일 설정. MAIL_TRANSPORT가 없으면 local이다. local은 비밀값 없이 로컬 메일함(Supabase 로컬 스택)으로 보낸다.
 * gmail은 SMTP_USER, SMTP_PASSWORD, MAIL_FROM이 모두 있어야 한다. 빠지면 null이고, 서버는 시작하되 메일만 연결하지 않는다.
 */
export function readMailConfig(env: NodeJS.ProcessEnv, warn: Warn = () => {}): SmtpMailerConfig | null {
  const kind = readText(env, 'MAIL_TRANSPORT') ?? 'local';
  if (!isMailTransportKind(kind)) {
    warn(`MAIL_TRANSPORT는 ${mailTransportKinds.join(' 또는 ')}만 쓸 수 있어 메일을 연결하지 않습니다.`);
    return null;
  }
  const from = readText(env, 'MAIL_FROM');
  if (kind === 'gmail') {
    const absent = missing(env, ['SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM']);
    if (absent.length > 0) {
      warn(`MAIL_TRANSPORT=gmail인데 ${absent.join(', ')}이(가) 없어 메일을 연결하지 않습니다.`);
      return null;
    }
    const host = readText(env, 'SMTP_HOST');
    const port = readPort(env, 'SMTP_PORT', warn);
    return {
      transport: 'gmail',
      from,
      user: readText(env, 'SMTP_USER'),
      password: env.SMTP_PASSWORD,
      ...(host ? { host } : {}),
      ...(port ? { port } : {}),
    };
  }
  // local은 Gmail용 SMTP_HOST·SMTP_PORT·SMTP_USER·SMTP_PASSWORD를 쓰지 않는다.
  // 같은 .env.local로 두 전송을 오가도 local 메일이 Gmail로 나가지 않게 한다.
  const host = readText(env, 'LOCAL_SMTP_HOST');
  const port = readPort(env, 'LOCAL_SMTP_PORT', warn);
  return { transport: 'local', ...(from ? { from } : {}), ...(host ? { host } : {}), ...(port ? { port } : {}) };
}

function connectMail(env: NodeJS.ProcessEnv, warn: Warn): Pick<AppDeps, 'mailer'> & { kind: MailTransportKind } | null {
  const mailConfig = readMailConfig(env, warn);
  if (mailConfig === null) return null;
  try {
    return { kind: mailConfig.transport, mailer: createSmtpMailer(mailConfig) };
  } catch {
    warn('메일 설정을 해석하지 못해 메일을 연결하지 않습니다.');
    return null;
  }
}

/**
 * 환경변수가 있는 묶음만 실제 구현으로 연결한다. 없는 묶음은 notConnected로 두어 서버가 비밀값 없이도 시작한다.
 * - DATABASE_URL → 모든 저장소(회원·기수·소식·Co-up·사진·정관·회비), UnitOfWork
 * - SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY → AuthGateway, FileStorage
 * - MAIL_TRANSPORT(기본 local)와 메일 설정 → Mailer
 * 이 함수는 파일을 읽거나 네트워크에 접속하지 않는다.
 */
export function createContainer(env: NodeJS.ProcessEnv = process.env, options: ContainerOptions = {}) {
  const warn = options.warn ?? ((message: string) => console.warn(message));
  const config = readConfig(env);
  const database = connectDatabase(env, warn);
  const supabase = connectSupabase(env, config, options, warn);
  const mail = connectMail(env, warn);

  const deps: AppDeps = {
    ...(database ?? notConnectedRepositories()),
    unitOfWork: database?.unitOfWork ?? notConnected('unitOfWork'),
    auth: supabase?.auth ?? notConnected('auth'),
    storage: supabase?.storage ?? notConnected('storage'),
    mailer: mail?.mailer ?? notConnected('mailer'),
    clock: { now: () => new Date() },
    ids: { next: () => crypto.randomUUID() },
    config,
  };
  const connections: Connections = {
    database: database !== null,
    supabase: supabase !== null,
    mail: mail?.kind ?? null,
  };
  return {
    port: Number(readText(env, 'PORT') ?? 8787),
    deps,
    connections,
  };
}
