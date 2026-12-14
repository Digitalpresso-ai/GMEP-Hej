import { Conflict } from '@gmep-hej/core';
import {
  contentContractSeed,
  defineCoupInterestRepositoryContract,
  defineCoupRepositoryContract,
  makeCoupAchievement,
  makeCoupInterest,
  makeCoupOpportunity,
  type ContentContractSeed,
} from '@gmep-hej/core/test-support';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DrizzleCoupInterestRepository, DrizzleCoupRepository } from '../../../src/db/repositories/coup-repository';
import { resetWithContentSeed } from '../support/content-seed';
import { createTestDatabase, type TestDatabase } from '../support/test-database';

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb.close();
});

const subject = async (seed: ContentContractSeed) => {
  const members = await resetWithContentSeed(testDb.db, () => testDb.reset(), seed);
  return { coups: new DrizzleCoupRepository(testDb.db), coupInterests: new DrizzleCoupInterestRepository(testDb.db), members };
};

defineCoupRepositoryContract('Drizzle(PGlite)', subject);
defineCoupInterestRepositoryContract('Drizzle(PGlite)', subject);

describe('DrizzleCoupRepository', () => {
  beforeEach(async () => {
    await resetWithContentSeed(testDb.db, () => testDb.reset(), contentContractSeed);
  });

  it('없는 회원을 파트너로 저장하면 DB 오류이고 게시물과 이전 파트너 목록이 그대로 남는다', async () => {
    const coups = new DrizzleCoupRepository(testDb.db);
    await coups.save(makeCoupAchievement(1, { partnerMemberIds: ['member-1'] }));
    const error: unknown = await coups
      .save(makeCoupAchievement(1, { partnerMemberIds: ['member-x'], result: '바뀐 결과' }))
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(await coups.findById('coup-1', { includeHidden: true })).toMatchObject({
      partnerMemberIds: ['member-1'],
      result: '컨소시엄 R&D 선정',
    });
  });

  it('트랜잭션 안에서도 저장하고, 관심 표시 중복 Conflict를 잡은 뒤 작업을 계속할 수 있다', async () => {
    await testDb.db.transaction(async (tx) => {
      const coups = new DrizzleCoupRepository(tx);
      const interests = new DrizzleCoupInterestRepository(tx);
      await coups.save(makeCoupOpportunity(1));
      await interests.add(makeCoupInterest('coup-1', 'member-1'));
      await expect(interests.add(makeCoupInterest('coup-1', 'member-1'))).rejects.toBeInstanceOf(Conflict);
      await interests.add(makeCoupInterest('coup-1', 'member-2'));
    });
    expect(await new DrizzleCoupInterestRepository(testDb.db).countByCoups(['coup-1'])).toEqual(new Map([['coup-1', 2]]));
  });
});
