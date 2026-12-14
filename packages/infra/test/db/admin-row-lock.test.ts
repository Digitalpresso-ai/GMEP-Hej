import { Conflict, createRevokeAdmin, lastAdminMessage } from '@gmep-hej/core';
import { fixtureCohorts, makeAdminMember, makeApprovedMember } from '@gmep-hej/core/test-support';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { schema } from '../../src/db/database';
import { DrizzleCohortRepository } from '../../src/db/repositories/cohort-repository';
import { DrizzleMemberRepository } from '../../src/db/repositories/member-repository';
import { DrizzleUnitOfWork } from '../../src/db/unit-of-work';
import { createTestDatabase, type TestDatabase } from './support/test-database';

// PGlite는 연결이 하나라 트랜잭션이 실제로 동시에 실행되지 않는다. 그래서 여기서는
// (1) 트랜잭션 안의 countAdmins가 관리자 행을 이 트랜잭션 이름으로 잠그는지,
// (2) 동시에 요청한 상호 해제에서 마지막 관리자 규칙이 지켜지는지를 확인한다.
// 잠금을 기다렸다가 바뀐 행으로 다시 세는 동작은 PostgreSQL의 READ COMMITTED 규칙이다.

describe('관리자 해제의 행 잠금', () => {
  let testDb: TestDatabase;
  const queries: string[] = [];

  beforeAll(async () => {
    testDb = await createTestDatabase();
  });

  afterAll(async () => {
    await testDb.close();
  });

  beforeEach(async () => {
    await testDb.reset();
    queries.length = 0;
    const cohorts = new DrizzleCohortRepository(testDb.db);
    for (const cohort of fixtureCohorts) await cohorts.save(cohort);
    const members = new DrizzleMemberRepository(testDb.db);
    await members.save(makeAdminMember(1));
    await members.save(makeAdminMember(2));
    await members.save(makeApprovedMember(3));
  });

  /** 실행한 SQL을 기록하는 연결. 같은 PGlite 인스턴스를 쓴다. */
  const loggedDb = () => drizzle({ client: testDb.client, schema, logger: { logQuery: (query) => queries.push(query) } });

  it('트랜잭션 안에서는 관리자 행만 FOR UPDATE로 잠그고 센다', async () => {
    const locked = await testDb.db.transaction(async (tx) => {
      expect(await new DrizzleMemberRepository(tx).countAdmins()).toBe(2);
      // FOR UPDATE로 잠근 행은 xmax가 현재 트랜잭션 ID가 된다.
      const result = (await tx.execute(
        sql`select id from members where xmax::text = (txid_current() % 4294967296)::text order by id`,
      )) as unknown as { rows: { id: string }[] };
      return result.rows.map((row) => row.id);
    });

    expect(locked).toEqual(['member-1', 'member-2']);
  });

  it('트랜잭션 밖에서는 잠그지 않고 센다', async () => {
    expect(await new DrizzleMemberRepository(loggedDb()).countAdmins()).toBe(2);

    expect(queries).toHaveLength(1);
    expect(queries[0]).not.toMatch(/for update/i);
  });

  it('관리자 해제 유스케이스는 DrizzleUnitOfWork 트랜잭션 안에서 잠그는 조회로 관리자 수를 센다', async () => {
    const revokeAdmin = createRevokeAdmin({ unitOfWork: new DrizzleUnitOfWork(loggedDb()) });

    await revokeAdmin.execute({ role: 'admin', memberId: 'member-1' }, { memberId: 'member-2' });

    expect(queries.filter((query) => /for update/i.test(query))).toHaveLength(1);
    expect(await new DrizzleMemberRepository(testDb.db).countAdmins()).toBe(1);
  });

  it('두 관리자가 동시에 서로를 해제하면 하나만 성공하고 관리자 한 명이 남는다', async () => {
    const revokeAdmin = createRevokeAdmin({ unitOfWork: new DrizzleUnitOfWork(testDb.db) });

    const results = await Promise.allSettled([
      revokeAdmin.execute({ role: 'admin', memberId: 'member-1' }, { memberId: 'member-2' }),
      revokeAdmin.execute({ role: 'admin', memberId: 'member-2' }, { memberId: 'member-1' }),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toEqual(new Conflict(lastAdminMessage));
    expect(await new DrizzleMemberRepository(testDb.db).countAdmins()).toBe(1);
  });
});
