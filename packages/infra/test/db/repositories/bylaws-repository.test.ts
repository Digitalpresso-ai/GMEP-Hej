import { defineBylawsRepositoryContract } from '@gmep-hej/core/test-support';
import { afterAll, beforeAll } from 'vitest';
import { DrizzleBylawsRepository } from '../../../src/db/repositories/bylaws-repository';
import { resetWithContentSeed } from '../support/content-seed';
import { createTestDatabase, type TestDatabase } from '../support/test-database';

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb.close();
});

defineBylawsRepositoryContract('Drizzle(PGlite)', async (seed) => {
  const members = await resetWithContentSeed(testDb.db, () => testDb.reset(), seed);
  return { bylaws: new DrizzleBylawsRepository(testDb.db), members };
});
