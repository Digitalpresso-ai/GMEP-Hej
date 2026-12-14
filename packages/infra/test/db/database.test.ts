import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, describe, expect, expectTypeOf, it } from 'vitest';
import { schema, type Database } from '../../src/db/database';

describe('PGlite에 Drizzle로 접속한다', () => {
  const client = new PGlite();
  const db = drizzle({ client, schema });

  afterAll(async () => {
    await client.close();
  });

  it('PGlite 연결을 저장소 구현이 받는 Database 타입으로 전달할 수 있다', () => {
    expectTypeOf(db).toExtend<Database>();
  });

  it('select 1을 실행한다', async () => {
    const result = await db.execute<{ one: number }>(sql`select 1 as one`);
    expect(result.rows).toEqual([{ one: 1 }]);
  });
});
