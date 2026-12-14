import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listPublicTableRowSecurity } from '../../src/db/row-security';
import { createTestDatabase, listPublicTables, type TestDatabase } from './support/test-database';

describe('listPublicTableRowSecurity', () => {
  let testDb: TestDatabase;

  beforeAll(async () => {
    testDb = await createTestDatabase();
  });

  afterAll(async () => {
    await testDb.close();
  });

  it('migration을 적용한 DB의 public 테이블을 모두 RLS 켜짐으로 돌려준다', async () => {
    const tables = await listPublicTableRowSecurity(testDb.db);

    expect(tables.map((table) => table.name)).toEqual(await listPublicTables(testDb.client));
    expect(tables.length).toBeGreaterThan(0);
    expect(tables.every((table) => table.enabled)).toBe(true);
  });

  it('RLS가 꺼진 테이블을 꺼짐으로 돌려준다', async () => {
    await testDb.client.exec('create table public.zz_rls_probe (id int)');
    try {
      const tables = await listPublicTableRowSecurity(testDb.db);

      expect(tables.find((table) => table.name === 'zz_rls_probe')).toEqual({ name: 'zz_rls_probe', enabled: false });
    } finally {
      await testDb.client.exec('drop table public.zz_rls_probe');
    }
  });
});
