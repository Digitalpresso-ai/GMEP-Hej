import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { schema, type Database } from '../../../src/db/database';

export const migrationsFolder = fileURLToPath(new URL('../../../src/db/migrations', import.meta.url));

export interface TestDatabase {
  readonly db: Database;
  readonly client: PGlite;
  /** public 스키마의 모든 테이블을 비운다. migration이 넣은 초기 데이터도 지운다. */
  reset(): Promise<void>;
  close(): Promise<void>;
}

/**
 * PGlite 인스턴스를 만들고 migration 폴더의 SQL 파일을 적용한다.
 * 인스턴스 생성과 migration 적용에 시간이 들어 테스트 파일마다 한 번 만들고, 테스트마다 reset()으로 비운다.
 *
 * 사용 예:
 *   const testDb = await createTestDatabase();
 *   beforeEach(() => testDb.reset());
 *   afterAll(() => testDb.close());
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const client = new PGlite();
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder });

  return {
    db,
    client,
    async reset() {
      const tables = await listPublicTables(client);
      if (tables.length === 0) return;
      const names = tables.map((name) => `"${name.replaceAll('"', '""')}"`).join(', ');
      await client.exec(`truncate table ${names} restart identity cascade`);
    },
    async close() {
      await client.close();
    },
  };
}

export async function listPublicTables(client: PGlite): Promise<string[]> {
  const result = await client.query<{ name: string }>(
    `select tablename as name from pg_tables where schemaname = 'public' order by tablename`,
  );
  return result.rows.map((row) => row.name);
}
