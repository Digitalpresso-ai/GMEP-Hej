import { Conflict } from '@gmep-hej/core';
import { defineMemberRepositoryContract, fixtureCohorts, makeMember } from '@gmep-hej/core/test-support';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DrizzleCohortRepository } from '../../../src/db/repositories/cohort-repository';
import { DrizzleMemberRepository } from '../../../src/db/repositories/member-repository';
import { createTestDatabase, type TestDatabase } from '../support/test-database';

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb.close();
});

async function resetWithCohorts(): Promise<void> {
  await testDb.reset();
  const cohortRepo = new DrizzleCohortRepository(testDb.db);
  for (const cohort of fixtureCohorts) await cohortRepo.save(cohort);
}

defineMemberRepositoryContract('Drizzle(PGlite)', async (seed) => {
  await testDb.reset();
  const cohortRepo = new DrizzleCohortRepository(testDb.db);
  for (const cohort of seed.cohorts) await cohortRepo.save(cohort);
  return new DrizzleMemberRepository(testDb.db);
});

describe('DrizzleMemberRepository', () => {
  beforeEach(resetWithCohorts);

  it('다른 회원이 쓰는 이메일로 기존 회원을 덮어써도 Conflict이고 기존 값이 남는다', async () => {
    const repo = new DrizzleMemberRepository(testDb.db);
    await repo.save(makeMember(1));
    await repo.save(makeMember(2));

    await expect(repo.save(makeMember(2, { email: 'member1@example.test' }))).rejects.toBeInstanceOf(Conflict);
    expect((await repo.findById('member-2'))?.email).toBe('member2@example.test');
  });

  it('없는 기수를 참조하면 Conflict가 아닌 DB 오류를 그대로 전달한다', async () => {
    const repo = new DrizzleMemberRepository(testDb.db);
    const error: unknown = await repo.save(makeMember(1, { cohortId: 'cohort-x' })).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(Conflict);
  });

  it('시각을 밀리초까지 그대로 돌려준다', async () => {
    const repo = new DrizzleMemberRepository(testDb.db);
    const createdAt = new Date('2026-03-04T05:06:07.089Z');
    await repo.save(makeMember(1, { createdAt, consentAt: createdAt }));
    expect((await repo.findById('member-1'))?.createdAt.toISOString()).toBe(createdAt.toISOString());
  });
});
