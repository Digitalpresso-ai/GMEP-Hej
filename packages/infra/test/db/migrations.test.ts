import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, listPublicTables, migrationsFolder, type TestDatabase } from './support/test-database';

describe('migration', () => {
  let testDb: TestDatabase;

  beforeAll(async () => {
    testDb = await createTestDatabase();
  });

  afterAll(async () => {
    await testDb.close();
  });

  it('폴더의 SQL 파일이 모두 journal에 등록돼 있다. 등록되지 않은 파일은 적용되지 않는다', () => {
    const journal = JSON.parse(readFileSync(join(migrationsFolder, 'meta', '_journal.json'), 'utf8')) as {
      entries: { tag: string }[];
    };
    const files = readdirSync(migrationsFolder)
      .filter((name) => name.endsWith('.sql'))
      .map((name) => name.replace(/\.sql$/, ''))
      .sort();
    expect(journal.entries.map((entry) => entry.tag).sort()).toEqual(files);
  });

  it('회원·기수·소식·Co-up·활동사진·정관·회비 테이블을 만든다', async () => {
    expect(await listPublicTables(testDb.client)).toEqual(
      expect.arrayContaining([
        'cohorts',
        'members',
        'news_posts',
        'coup_posts',
        'coup_partners',
        'coup_interests',
        'activity_photos',
        'bylaws_revisions',
        'dues_settings',
        'dues_payments',
      ]),
    );
  });

  it('public 스키마의 모든 테이블에 RLS가 켜져 있고 정책이 없다', async () => {
    const tables = await testDb.client.query<{ name: string; rls: boolean }>(
      `select c.relname as name, c.relrowsecurity as rls
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind in ('r', 'p')
        order by c.relname`,
    );
    expect(tables.rows.length).toBeGreaterThan(0);
    expect(tables.rows.filter((row) => !row.rls).map((row) => row.name)).toEqual([]);

    const policies = await testDb.client.query<{ name: string }>(
      `select tablename || '.' || policyname as name from pg_policies where schemaname = 'public'`,
    );
    expect(policies.rows).toEqual([]);
  });

  describe('RLS를 우회하지 않는 역할', () => {
    // Supabase Data API가 쓰는 역할 이름과 같게 만든다. Supabase는 이 역할들에 public 테이블 권한을 기본으로 준다.
    const roles = ['anon', 'authenticated'] as const;

    beforeAll(async () => {
      await testDb.reset();
      await testDb.client.exec(`
        insert into cohorts (id, label, sort_order) values ('cohort-rls', '테스트 기수', 1);
        insert into members (id, name, cohort_id, email, status, consent_at, created_at)
          values ('member-rls', '회원', 'cohort-rls', 'rls@example.test', 'approved', now(), now());
        insert into news_posts (id, kind, title, source, date, author_id, created_at)
          values ('news-rls', 'press', '제목', '매체', '2026-01-01', 'member-rls', now());
        insert into coup_posts (id, kind, title, category, recruit_status, partner_wanted, author_id, created_at)
          values ('coup-rls', 'opportunity', '제목', 'other', 'open', '파트너', 'member-rls', now());
        insert into coup_partners (coup_id, member_id, position) values ('coup-rls', 'member-rls', 0);
        insert into coup_interests (coup_id, member_id, created_at) values ('coup-rls', 'member-rls', now());
        insert into activity_photos (id, path, event_name, date, author_id, created_at)
          values ('photo-rls', 'activity-photos/member-rls/f/original.jpg', '행사', '2026-01-01', 'member-rls', now());
        insert into bylaws_revisions (version, text, revised_at) values (1, '제1조(명칭) 테스트', now());
        insert into dues_settings (id, monthly_amount_won, updated_at) values ('current', 50000, now());
        insert into dues_payments (id, month, member_id, paid_at) values ('dues-rls', '2026-01', 'member-rls', now());
      `);
      for (const role of roles) {
        await testDb.client.exec(`
          create role ${role} nologin;
          grant usage on schema public to ${role};
          grant select, insert, update, delete on all tables in schema public to ${role};
        `);
      }
    });

    it.each(roles)('%s 역할로 조회하면 모든 테이블에서 행이 보이지 않는다', async (role) => {
      // 행이 없는 테이블은 이 검사로 확인할 수 없다. 위 beforeAll이 모든 테이블에 행을 하나씩 넣어,
      // 테이블을 추가하고 행을 넣지 않으면 마지막 비교가 실패한다.
      const checked: string[] = [];
      for (const table of await listPublicTables(testDb.client)) {
        const asOwner = await testDb.client.query<{ n: number }>(`select count(*)::int as n from "${table}"`);
        if (asOwner.rows[0]?.n === 0) continue;
        checked.push(table);

        await testDb.client.exec(`set role ${role}`);
        try {
          const asRole = await testDb.client.query<{ n: number }>(`select count(*)::int as n from "${table}"`);
          expect(asRole.rows[0]?.n, table).toBe(0);
        } finally {
          await testDb.client.exec('reset role');
        }
      }
      expect(checked).toEqual(await listPublicTables(testDb.client));
    });

    it.each(roles)('%s 역할은 행을 추가할 수 없다', async (role) => {
      await testDb.client.exec(`set role ${role}`);
      try {
        await expect(
          testDb.client.query(`insert into cohorts (id, label, sort_order) values ('cohort-x', 'x', 9)`),
        ).rejects.toThrow(/row-level security/);
      } finally {
        await testDb.client.exec('reset role');
      }
    });
  });
});
