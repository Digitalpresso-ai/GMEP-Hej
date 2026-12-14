import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DrizzleCohortRepository } from '../../src/db/repositories/cohort-repository';
import { initialCohorts, seedInitialCohorts } from '../../src/db/seed';
import { createTestDatabase, type TestDatabase } from './support/test-database';

describe('초기 기수', () => {
  let testDb: TestDatabase;
  let cohorts: DrizzleCohortRepository;

  beforeAll(async () => {
    testDb = await createTestDatabase();
    cohorts = new DrizzleCohortRepository(testDb.db);
  });

  afterAll(async () => {
    await testDb.close();
  });

  it('migration을 적용하면 initialCohorts와 같은 기수가 들어 있다', async () => {
    expect(await cohorts.list()).toEqual(initialCohorts);
    expect(initialCohorts.map((c) => c.label)).toEqual(['Hej 1기 (2026)', 'Hej 2기 (2027)']);
  });

  describe('seedInitialCohorts', () => {
    beforeEach(async () => {
      await testDb.reset();
    });

    it('빈 DB에 초기 기수를 넣고, 여러 번 실행해도 결과가 같다', async () => {
      await seedInitialCohorts(testDb.db);
      const first = await cohorts.list();
      await seedInitialCohorts(testDb.db);
      await seedInitialCohorts(testDb.db);
      expect(first).toEqual(initialCohorts);
      expect(await cohorts.list()).toEqual(first);
    });

    it('관리자가 고친 이름과 추가한 기수를 덮어쓰거나 지우지 않는다', async () => {
      await seedInitialCohorts(testDb.db);
      await cohorts.save({ id: 'hej-1', label: 'Hej 1기', sortOrder: 1 });
      await cohorts.save({ id: 'hej-3', label: 'Hej 3기 (2028)', sortOrder: 3 });
      await seedInitialCohorts(testDb.db);
      expect(await cohorts.list()).toEqual([
        { id: 'hej-1', label: 'Hej 1기', sortOrder: 1 },
        { id: 'hej-2', label: 'Hej 2기 (2027)', sortOrder: 2 },
        { id: 'hej-3', label: 'Hej 3기 (2028)', sortOrder: 3 },
      ]);
    });
  });
});
