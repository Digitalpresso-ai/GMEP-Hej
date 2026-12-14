import { randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { schema, type Database } from '../../../src/db/database';
import { migrationsFolder } from '../../db/support/test-database';

export interface PostgresTestDatabase {
  readonly db: Database;
  readonly sql: postgres.Sql;
  /** public 스키마의 모든 테이블을 비운다. */
  reset(): Promise<void>;
  /** 연결을 닫고 테스트용 데이터베이스를 지운다. */
  close(): Promise<void>;
}

/**
 * 로컬 스택의 PostgreSQL 서버에 테스트용 데이터베이스를 새로 만들고 migration을 적용한다.
 * 앱이 쓰는 postgres 데이터베이스의 데이터를 지우지 않도록 테스트마다 비우는 작업은 이 데이터베이스에서만 한다.
 * 운영 연결과 같은 postgres.js 드라이버와 prepare: false 설정을 쓴다.
 */
export async function createPostgresTestDatabase(databaseUrl: string): Promise<PostgresTestDatabase> {
  const name = `gmep_hej_it_${randomUUID().replaceAll('-', '')}`;
  const admin = postgres(databaseUrl, { prepare: false, max: 1, onnotice: () => {} });
  await admin.unsafe(`create database "${name}"`);

  const url = new URL(databaseUrl);
  url.pathname = `/${name}`;
  const sql = postgres(url.toString(), { prepare: false, onnotice: () => {} });
  const db = drizzle({ client: sql, schema });
  await migrate(db, { migrationsFolder });

  return {
    db,
    sql,
    async reset() {
      const rows = await sql<{ name: string }[]>`select tablename as name from pg_tables where schemaname = 'public'`;
      if (rows.length === 0) return;
      const names = rows.map((row) => `"${row.name.replaceAll('"', '""')}"`).join(', ');
      await sql.unsafe(`truncate table ${names} restart identity cascade`);
    },
    async close() {
      await sql.end();
      await admin.unsafe(`drop database if exists "${name}" with (force)`);
      await admin.end();
    },
  };
}
