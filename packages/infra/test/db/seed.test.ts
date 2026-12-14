import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { countBylawsArticles, parseBylaws } from '@gmep-hej/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DrizzleBylawsRepository } from '../../src/db/repositories/bylaws-repository';
import { DrizzleCohortRepository } from '../../src/db/repositories/cohort-repository';
import { initialCohorts, seedInitialCohorts } from '../../src/db/seed';
import { createTestDatabase, migrationsFolder, type TestDatabase } from './support/test-database';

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

describe('초기 정관', () => {
  // 공개 저장소에 들어 있는 정관 초안 파일. migration 0003은 이 내용(끝 줄바꿈 제외)을 1판으로 넣는다.
  const draft = readFileSync(new URL('../../../../docs/requirements/bylaws.txt', import.meta.url), 'utf8').replace(/\n$/, '');
  const seedSql = readFileSync(join(migrationsFolder, '0003_seed_initial_bylaws.sql'), 'utf8');
  let testDb: TestDatabase;
  let bylaws: DrizzleBylawsRepository;

  beforeAll(async () => {
    testDb = await createTestDatabase();
    bylaws = new DrizzleBylawsRepository(testDb.db);
  });

  afterAll(async () => {
    await testDb.close();
  });

  it('migration을 적용하면 정관 초안이 1판으로 들어 있다', async () => {
    const revisions = await bylaws.listRevisions();
    expect(revisions).toHaveLength(1);
    expect(revisions[0]).toMatchObject({ version: 1, text: draft, revisionNote: '정관 초안', revisedBy: null });
  });

  it('초안은 7개 장과 부칙, 22개 조로 나뉜다', () => {
    const blocks = parseBylaws(draft);
    expect(blocks.filter((b) => b.type === 'chapter').map((b) => b.title)).toEqual([
      '총칙',
      '회원',
      '임원',
      '회의',
      '재정',
      '운영 원칙',
      '개정과 해산',
      '부칙',
    ]);
    expect(countBylawsArticles(blocks)).toBe(22);
  });

  it('판이 이미 있으면 다시 실행해도 넣지 않고, 판이 없으면 넣는다', async () => {
    await testDb.client.exec(seedSql);
    expect(await bylaws.listRevisions()).toHaveLength(1);

    await testDb.reset();
    await testDb.client.exec(`insert into bylaws_revisions (version, text, revised_at) values (5, '개정 정관', now())`);
    await testDb.client.exec(seedSql);
    expect((await bylaws.listRevisions()).map((r) => r.version)).toEqual([5]);

    await testDb.reset();
    await testDb.client.exec(seedSql);
    expect((await bylaws.findLatest())?.text).toBe(draft);
  });
});
