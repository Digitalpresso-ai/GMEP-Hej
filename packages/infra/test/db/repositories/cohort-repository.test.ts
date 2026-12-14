import { Conflict } from '@gmep-hej/core';
import { defineCohortRepositoryContract } from '@gmep-hej/core/test-support';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DrizzleCohortRepository } from '../../../src/db/repositories/cohort-repository';
import { createTestDatabase, type TestDatabase } from '../support/test-database';

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb.close();
});

defineCohortRepositoryContract('Drizzle(PGlite)', async () => {
  await testDb.reset();
  return new DrizzleCohortRepository(testDb.db);
});

describe('DrizzleCohortRepository 오류 변환', () => {
  beforeEach(async () => {
    await testDb.reset();
  });

  it('회원이 있는 기수를 삭제하면 Conflict이고 기수는 남는다', async () => {
    const cohortRepo = new DrizzleCohortRepository(testDb.db);
    await cohortRepo.save({ id: 'cohort-1', label: '테스트 1기', sortOrder: 1 });
    await testDb.client.exec(`
      insert into members (id, name, cohort_id, email, status, consent_at, created_at)
        values ('member-1', '회원1', 'cohort-1', 'member1@example.test', 'pending', now(), now())
    `);

    await expect(cohortRepo.delete('cohort-1')).rejects.toBeInstanceOf(Conflict);
    expect(await cohortRepo.findById('cohort-1')).not.toBeNull();
  });
});
