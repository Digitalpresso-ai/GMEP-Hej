import { Conflict, createRevokeAdmin, lastAdminMessage } from '@gmep-hej/core';
import {
  defineActivityPhotoRepositoryContract,
  defineBylawsRepositoryContract,
  defineCohortRepositoryContract,
  defineCoupInterestRepositoryContract,
  defineCoupRepositoryContract,
  defineDuesRepositoryContract,
  defineMemberRepositoryContract,
  defineNewsRepositoryContract,
  fixtureCohorts,
  makeAdminMember,
  makeMember,
  type ContentContractSeed,
} from '@gmep-hej/core/test-support';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DrizzleCohortRepository } from '../../src/db/repositories/cohort-repository';
import { DrizzleMemberRepository } from '../../src/db/repositories/member-repository';
import { createDrizzleRepositories, DrizzleUnitOfWork } from '../../src/db/unit-of-work';
import { resetWithContentSeed } from '../db/support/content-seed';
import { createPostgresTestDatabase, type PostgresTestDatabase } from './support/postgres-database';

// PGlite에서만 확인했던 동작을 로컬 스택의 PostgreSQL과 postgres.js 드라이버로 다시 확인한다.
// DATABASE_URL(로컬 스택의 DB 주소)을 주지 않으면 건너뛴다. pnpm test:integration:local이 넘긴다.
// 테스트용 데이터베이스를 따로 만들어 쓰고 끝나면 지운다.

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('PostgreSQL(로컬 스택)', () => {
  let testDb: PostgresTestDatabase;

  beforeAll(async () => {
    testDb = await createPostgresTestDatabase(databaseUrl!);
  });

  afterAll(async () => {
    await testDb?.close();
  });

  async function resetWithCohorts(): Promise<void> {
    await testDb.reset();
    const cohorts = new DrizzleCohortRepository(testDb.db);
    for (const cohort of fixtureCohorts) await cohorts.save(cohort);
  }

  defineMemberRepositoryContract('Drizzle(PostgreSQL)', async (seed) => {
    await testDb.reset();
    const cohorts = new DrizzleCohortRepository(testDb.db);
    for (const cohort of seed.cohorts) await cohorts.save(cohort);
    return new DrizzleMemberRepository(testDb.db);
  });

  defineCohortRepositoryContract('Drizzle(PostgreSQL)', async () => {
    await testDb.reset();
    return new DrizzleCohortRepository(testDb.db);
  });

  // 소식·Co-up·사진·정관·회비 계약. 회원 삭제 규칙(작성자 NULL, 관심 표시·파트너 삭제, 회비 기록의 회원 참조 NULL)을
  // PostgreSQL의 외래키 동작으로 확인한다.
  const content = async (seed: ContentContractSeed) => {
    const members = await resetWithContentSeed(testDb.db, () => testDb.reset(), seed);
    return { ...createDrizzleRepositories(testDb.db), members };
  };
  defineNewsRepositoryContract('Drizzle(PostgreSQL)', content);
  defineCoupRepositoryContract('Drizzle(PostgreSQL)', content);
  defineCoupInterestRepositoryContract('Drizzle(PostgreSQL)', content);
  defineActivityPhotoRepositoryContract('Drizzle(PostgreSQL)', content);
  defineBylawsRepositoryContract('Drizzle(PostgreSQL)', content);
  defineDuesRepositoryContract('Drizzle(PostgreSQL)', content);

  describe('오류 변환', () => {
    beforeEach(resetWithCohorts);

    it('이메일 중복 저장은 postgres.js 오류의 제약 이름으로 판정해 Conflict가 된다', async () => {
      const members = new DrizzleMemberRepository(testDb.db);
      await members.save(makeMember(1));

      await expect(members.save(makeMember(2, { email: 'member1@example.test' }))).rejects.toBeInstanceOf(Conflict);
      expect(await members.findById('member-2')).toBeNull();
    });

    it('회원이 있는 기수 삭제는 Conflict이고 기수는 남는다', async () => {
      await new DrizzleMemberRepository(testDb.db).save(makeMember(1));
      const cohorts = new DrizzleCohortRepository(testDb.db);

      await expect(cohorts.delete('cohort-1')).rejects.toBeInstanceOf(Conflict);
      expect(await cohorts.findById('cohort-1')).not.toBeNull();
    });

    it('없는 기수를 참조하면 Conflict가 아닌 DB 오류를 그대로 전달한다', async () => {
      const error: unknown = await new DrizzleMemberRepository(testDb.db)
        .save(makeMember(1, { cohortId: 'cohort-x' }))
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(Conflict);
    });
  });

  describe('트랜잭션', () => {
    beforeEach(resetWithCohorts);

    const outside = () => createDrizzleRepositories(testDb.db);

    it('트랜잭션 안에서 Conflict를 잡으면 savepoint로 실패한 문장만 되돌리고 작업을 계속한다', async () => {
      await outside().members.save(makeMember(1));

      await new DrizzleUnitOfWork(testDb.db).run(async ({ cohorts, members }) => {
        await expect(members.save(makeMember(2, { email: 'member1@example.test' }))).rejects.toBeInstanceOf(Conflict);
        await expect(cohorts.delete('cohort-1')).rejects.toBeInstanceOf(Conflict);
        await members.save(makeMember(3));
      });

      expect(await outside().members.findById('member-3')).not.toBeNull();
      expect(await outside().members.findById('member-2')).toBeNull();
      expect(await outside().cohorts.findById('cohort-1')).not.toBeNull();
    });

    it('work가 오류로 끝나면 그 전의 변경을 모두 되돌린다', async () => {
      const failure = new Error('중간 실패');
      await expect(
        new DrizzleUnitOfWork(testDb.db).run(async ({ members }) => {
          await members.save(makeMember(1));
          throw failure;
        }),
      ).rejects.toBe(failure);
      expect(await outside().members.findById('member-1')).toBeNull();
    });

    it('관리자 두 명이 동시에 서로를 해제하면 한쪽만 성공하고 관리자가 한 명 남는다', async () => {
      await outside().members.save(makeAdminMember(1));
      await outside().members.save(makeAdminMember(2));
      const revokeAdmin = createRevokeAdmin({ unitOfWork: new DrizzleUnitOfWork(testDb.db) });

      const results = await Promise.allSettled([
        revokeAdmin.execute({ role: 'admin', memberId: 'member-1' }, { memberId: 'member-2' }),
        revokeAdmin.execute({ role: 'admin', memberId: 'member-2' }, { memberId: 'member-1' }),
      ]);

      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.find((result) => result.status === 'rejected');
      expect(rejected?.reason).toBeInstanceOf(Conflict);
      expect((rejected?.reason as Error).message).toBe(lastAdminMessage);
      expect(await outside().members.countAdmins()).toBe(1);
    });
  });
});
