import { is } from 'drizzle-orm';
import { PgTransaction } from 'drizzle-orm/pg-core';
import type { Database } from './database';

export const pgErrorCodes = {
  uniqueViolation: '23505',
  foreignKeyViolation: '23503',
  /** ON DELETE RESTRICT 외래키가 참조된 행의 삭제를 막을 때 */
  restrictViolation: '23001',
} as const;

export interface PgErrorInfo {
  readonly code: string;
  readonly constraint: string | undefined;
}

/**
 * Drizzle은 드라이버 오류를 DrizzleQueryError의 cause로 감싼다.
 * 제약 이름 속성은 postgres.js가 constraint_name, PGlite가 constraint라서 둘 다 읽는다.
 */
export function findPgError(error: unknown): PgErrorInfo | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && typeof current === 'object' && current !== null; depth += 1) {
    const candidate = current as { code?: unknown; constraint?: unknown; constraint_name?: unknown; cause?: unknown };
    if (typeof candidate.code === 'string' && /^[0-9A-Z]{5}$/.test(candidate.code)) {
      const constraint = candidate.constraint_name ?? candidate.constraint;
      return { code: candidate.code, constraint: typeof constraint === 'string' ? constraint : undefined };
    }
    current = candidate.cause;
  }
  return undefined;
}

/**
 * 실패할 수 있는 문장을 트랜잭션 안에서 실행할 때 savepoint로 감싼다.
 * PostgreSQL은 문장 하나가 실패하면 트랜잭션 전체를 중단 상태로 만든다. 유스케이스가 Conflict를 잡고
 * 같은 트랜잭션에서 작업을 계속할 수 있도록, 실패한 문장만 되돌린다. 트랜잭션 밖에서는 그대로 실행한다.
 */
export function runIsolated<T>(db: Database, statement: (db: Database) => Promise<T>): Promise<T> {
  if (inTransaction(db)) return db.transaction((savepoint) => statement(savepoint));
  return statement(db);
}

/** DrizzleUnitOfWork가 넘긴 트랜잭션 연결인지 */
export function inTransaction(db: Database): boolean {
  return is(db, PgTransaction);
}
