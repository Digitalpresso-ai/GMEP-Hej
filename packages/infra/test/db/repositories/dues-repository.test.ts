import { contentContractSeed, defineDuesRepositoryContract, makeDuesPayment } from '@gmep-hej/core/test-support';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DrizzleDuesRepository } from '../../../src/db/repositories/dues-repository';
import { resetWithContentSeed } from '../support/content-seed';
import { createTestDatabase, type TestDatabase } from '../support/test-database';

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb.close();
});

defineDuesRepositoryContract('Drizzle(PGlite)', async (seed) => {
  const members = await resetWithContentSeed(testDb.db, () => testDb.reset(), seed);
  return { dues: new DrizzleDuesRepository(testDb.db), members };
});

describe('DrizzleDuesRepository', () => {
  beforeEach(async () => {
    await resetWithContentSeed(testDb.db, () => testDb.reset(), contentContractSeed);
  });

  it('월 형식이 아닌 값은 DB check 제약이 거부한다', async () => {
    const error: unknown = await new DrizzleDuesRepository(testDb.db)
      .markPaid(makeDuesPayment(1, { month: '2026-13' }))
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
  });

  it('탈퇴한 회원의 기록(memberId null)이 같은 달에 여러 개 남을 수 있다', async () => {
    const dues = new DrizzleDuesRepository(testDb.db);
    await dues.markPaid(makeDuesPayment(1, { id: 'dues-1' }));
    await dues.markPaid(makeDuesPayment(2, { id: 'dues-2' }));
    await testDb.client.exec(`delete from members where id in ('member-1', 'member-2')`);
    expect((await dues.listPayments('2026-01')).map((p) => p.memberId)).toEqual([null, null]);
  });
});
