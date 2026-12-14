import { defineActivityPhotoRepositoryContract } from '@gmep-hej/core/test-support';
import { afterAll, beforeAll } from 'vitest';
import { DrizzleActivityPhotoRepository } from '../../../src/db/repositories/activity-photo-repository';
import { resetWithContentSeed } from '../support/content-seed';
import { createTestDatabase, type TestDatabase } from '../support/test-database';

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb.close();
});

defineActivityPhotoRepositoryContract('Drizzle(PGlite)', async (seed) => {
  const members = await resetWithContentSeed(testDb.db, () => testDb.reset(), seed);
  return { photos: new DrizzleActivityPhotoRepository(testDb.db), members };
});
