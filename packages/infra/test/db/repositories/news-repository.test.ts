import { defineNewsRepositoryContract } from '@gmep-hej/core/test-support';
import { afterAll, beforeAll } from 'vitest';
import { DrizzleNewsRepository } from '../../../src/db/repositories/news-repository';
import { resetWithContentSeed } from '../support/content-seed';
import { createTestDatabase, type TestDatabase } from '../support/test-database';

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb.close();
});

defineNewsRepositoryContract('Drizzle(PGlite)', async (seed) => {
  const members = await resetWithContentSeed(testDb.db, () => testDb.reset(), seed);
  return { news: new DrizzleNewsRepository(testDb.db), members };
});
