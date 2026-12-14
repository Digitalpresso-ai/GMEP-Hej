import { Conflict } from '@gmep-hej/core';
import {
  fixtureCohorts,
  makeApprovedMember,
  makeCoupAchievement,
  makeDuesPayment,
  makeMember,
  makeNewsPost,
} from '@gmep-hej/core/test-support';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDrizzleRepositories, DrizzleUnitOfWork } from '../../src/db/unit-of-work';
import { createTestDatabase, type TestDatabase } from './support/test-database';

describe('DrizzleUnitOfWork', () => {
  let testDb: TestDatabase;
  let uow: DrizzleUnitOfWork;

  beforeAll(async () => {
    testDb = await createTestDatabase();
    uow = new DrizzleUnitOfWork(testDb.db);
  });

  afterAll(async () => {
    await testDb.close();
  });

  beforeEach(async () => {
    await testDb.reset();
  });

  const outside = () => createDrizzleRepositories(testDb.db);

  it('성공하면 두 저장소의 변경이 모두 반영되고 work의 반환 값을 돌려준다', async () => {
    const result = await uow.run(async ({ cohorts, members }) => {
      await cohorts.save(fixtureCohorts[0]!);
      await members.save(makeMember(1));
      // 같은 트랜잭션 안에서는 방금 저장한 값이 보인다.
      return (await members.findById('member-1'))?.cohortId;
    });

    expect(result).toBe('cohort-1');
    expect(await outside().cohorts.findById('cohort-1')).not.toBeNull();
    expect(await outside().members.findById('member-1')).not.toBeNull();
  });

  it('work가 오류를 발생시키면 모든 변경을 되돌리고 같은 오류를 다시 발생시킨다', async () => {
    const failure = new Error('중간 실패');

    await expect(
      uow.run(async ({ cohorts, members }) => {
        await cohorts.save(fixtureCohorts[0]!);
        await members.save(makeMember(1));
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(await outside().cohorts.list()).toEqual([]);
    expect(await outside().members.findById('member-1')).toBeNull();
  });

  it('저장소의 Conflict로 끝나면 그 전의 변경도 되돌린다', async () => {
    await outside().cohorts.save(fixtureCohorts[0]!);
    await outside().members.save(makeMember(1));

    await expect(
      uow.run(async ({ members }) => {
        await members.save(makeMember(1, { name: '바뀐이름' }));
        await members.save(makeMember(2, { email: 'member1@example.test' }));
      }),
    ).rejects.toBeInstanceOf(Conflict);

    expect((await outside().members.findById('member-1'))?.name).toBe('회원1');
    expect(await outside().members.findById('member-2')).toBeNull();
  });

  it('work가 Conflict를 잡으면 같은 트랜잭션에서 작업을 계속할 수 있다', async () => {
    await outside().cohorts.save(fixtureCohorts[0]!);
    await outside().members.save(makeMember(1));

    await uow.run(async ({ cohorts, members }) => {
      await expect(members.save(makeMember(2, { email: 'member1@example.test' }))).rejects.toBeInstanceOf(Conflict);
      await expect(cohorts.delete('cohort-1')).rejects.toBeInstanceOf(Conflict);
      await members.save(makeMember(3));
    });

    expect(await outside().members.findById('member-3')).not.toBeNull();
    expect(await outside().members.findById('member-2')).toBeNull();
  });

  it('트랜잭션 안의 모든 저장소가 같은 트랜잭션을 쓴다. 실패하면 소식·Co-up 파트너·회비 변경도 되돌린다', async () => {
    await outside().cohorts.save(fixtureCohorts[0]!);
    await outside().members.save(makeApprovedMember(1));
    await outside().members.save(makeApprovedMember(2));
    await outside().members.save(makeApprovedMember(3));

    await expect(
      uow.run(async (repositories) => {
        expect(Object.keys(repositories).sort()).toEqual(
          ['bylaws', 'cohorts', 'coupInterests', 'coups', 'dues', 'members', 'news', 'photos'].sort(),
        );
        await repositories.news.save(makeNewsPost(1));
        await repositories.coups.save(makeCoupAchievement(1));
        await repositories.dues.markPaid(makeDuesPayment(1));
        throw new Error('중간 실패');
      }),
    ).rejects.toThrow('중간 실패');

    expect(await outside().news.list({ includeHidden: true })).toEqual([]);
    expect(await outside().coups.listAchievements({ includeHidden: true })).toEqual([]);
    expect(await outside().dues.listPayments('2026-01')).toEqual([]);
  });
});
