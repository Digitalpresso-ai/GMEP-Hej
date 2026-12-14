import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export { schema };

// 저장소 구현은 이 타입만 받는다. 운영은 postgres.js, 테스트는 PGlite 연결을 전달한다.
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export function createDatabase(databaseUrl: string): Database {
  // Supabase transaction pooler는 prepared statement를 지원하지 않는다.
  const client = postgres(databaseUrl, { prepare: false });
  return drizzle({ client, schema });
}
