import type {
  AuthGateway,
  Clock,
  FileStorage,
  IdGenerator,
  Mailer,
  TransactionRepositories,
  UnitOfWork,
} from '@gmep-hej/core';

export interface AppConfig {
  /** 웹 서비스 주소(origin). 변경 요청의 Origin 헤더를 이 값과 비교한다. 예: 'https://app.example.test' */
  readonly appOrigin: string;
  /** false는 로컬 http 개발에서만 쓴다. true이면 세션 쿠키에 Secure와 __Host- 접두어를 붙인다. */
  readonly cookieSecure: boolean;
  /** 세션 쿠키의 Max-Age(초). 브라우저를 닫아도 로그인이 유지되도록 지정한다. */
  readonly sessionMaxAgeSeconds: number;
  /** Vercel cron 요청의 Authorization: Bearer 값. 없으면 cron 경로는 모든 요청을 거부한다. */
  readonly cronSecret?: string;
}

export const defaultSessionMaxAgeSeconds = 60 * 60 * 24 * 30;

/** 500 응답의 원인을 기록한다. 테스트에서 기록 내용을 확인할 수 있게 교체할 수 있다. */
export interface AppLogger {
  error(entry: Readonly<Record<string, unknown>>): void;
}

/** 저장소는 TransactionRepositories의 필드(members, cohorts, news, coups, coupInterests, photos, bylaws, dues)다. */
export interface AppDeps extends TransactionRepositories {
  readonly auth: AuthGateway;
  readonly storage: FileStorage;
  readonly mailer: Mailer;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly unitOfWork: UnitOfWork;
  readonly config: AppConfig;
  /** 생략하면 console.error로 기록한다. */
  readonly logger?: AppLogger;
}
