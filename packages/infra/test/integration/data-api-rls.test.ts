import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServerClient } from '../../src/supabase';

// 완료 기준 "승인 전 사용자가 명부·연락처를 API로도 조회 불가"의 DB 쪽 확인이다.
// 브라우저가 Supabase Data API(PostgREST)에 publishable key로 직접 요청해도 모든 테이블의 데이터를
// 받지 못하고 쓰기가 거부되는지 본다. 로그인한 승인 대기 회원의 토큰(authenticated 역할)도 같은지 본다.
// DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY가 모두 있어야 실행한다.
// Data API는 앱의 postgres 데이터베이스를 보므로 그곳에 가짜 행을 넣고, 끝나면 지운다.

const env = {
  databaseUrl: process.env.DATABASE_URL,
  url: process.env.SUPABASE_URL,
  publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY,
  secretKey: process.env.SUPABASE_SECRET_KEY,
};
const configured = Object.values(env).every(Boolean);

describe.skipIf(!configured)('Supabase Data API와 RLS', () => {
  const suffix = randomUUID().slice(0, 8);
  const cohortId = `it-rls-${suffix}`;
  const memberId = `it-rls-member-${suffix}`;
  const email = `it-rls-${suffix}@example.test`;
  const contentId = `it-rls-content-${suffix}`;
  // 소식·Co-up·사진·정관·회비 테이블. 정관 판은 migration이 넣은 초기 판이 있어 따로 넣지 않는다.
  const contentTables = [
    'news_posts',
    'coup_posts',
    'coup_partners',
    'coup_interests',
    'activity_photos',
    'bylaws_revisions',
    'dues_settings',
    'dues_payments',
  ] as const;
  const connection = { url: env.url!, publishableKey: env.publishableKey!, secretKey: env.secretKey! };
  let sql: postgres.Sql;
  let accountId: string | undefined;
  const clients: { name: string; client: () => Promise<SupabaseClient> }[] = [];

  beforeAll(async () => {
    sql = postgres(env.databaseUrl!, { prepare: false, onnotice: () => {} });
    await sql`insert into cohorts (id, label, sort_order) values (${cohortId}, '테스트 기수', 99)`;
    await sql`
      insert into members (id, name, cohort_id, email, phone, status, consent_at, created_at)
      values (${memberId}, '회원1', ${cohortId}, ${email}, '010-0000-0000', 'approved', now(), now())`;
    await sql`insert into news_posts (id, kind, title, source, date, author_id, created_at)
      values (${contentId}, 'press', '제목', '테스트매체', '2026-01-01', ${memberId}, now())`;
    await sql`insert into coup_posts (id, kind, title, result, achieved_on, author_id, created_at)
      values (${contentId}, 'achievement', '제목', '선정', '2026-01-01', ${memberId}, now())`;
    await sql`insert into coup_partners (coup_id, member_id, position) values (${contentId}, ${memberId}, 0)`;
    await sql`insert into coup_interests (coup_id, member_id, created_at) values (${contentId}, ${memberId}, now())`;
    await sql`insert into activity_photos (id, path, event_name, date, author_id, created_at)
      values (${contentId}, ${`activity-photos/${memberId}/f/original.jpg`}, '행사', '2026-01-01', ${memberId}, now())`;
    await sql`insert into dues_payments (id, month, member_id, paid_at) values (${contentId}, '2026-01', ${memberId}, now())`;

    const admin = createServerClient(connection, connection.secretKey);
    const password = `pw-${randomUUID()}`;
    const created = await admin.auth.admin.createUser({ email: `it-rls-user-${suffix}@example.test`, password, email_confirm: true });
    if (created.error) throw created.error;
    accountId = created.data.user.id;

    clients.push({ name: '비로그인(anon)', client: async () => createServerClient(connection, connection.publishableKey) });
    clients.push({
      name: '로그인한 승인 대기 회원(authenticated)',
      client: async () => {
        const client = createServerClient(connection, connection.publishableKey);
        const { error } = await client.auth.signInWithPassword({ email: `it-rls-user-${suffix}@example.test`, password });
        if (error) throw error;
        return client;
      },
    });
  });

  afterAll(async () => {
    if (accountId) await createServerClient(connection, connection.secretKey).auth.admin.deleteUser(accountId);
    if (sql) {
      await sql`delete from news_posts where id like 'it-rls-%'`;
      await sql`delete from coup_posts where id like 'it-rls-%'`;
      await sql`delete from activity_photos where id like 'it-rls-%'`;
      await sql`delete from dues_payments where id like 'it-rls-%'`;
      await sql`delete from members where id = ${memberId} or email like 'it-rls-%@example.test'`;
      await sql`delete from cohorts where id like 'it-rls-%'`;
      await sql.end();
    }
  });

  it('두 경우 모두 members·cohorts를 조회하면 행이 하나도 오지 않는다', async () => {
    for (const { name, client } of clients) {
      const api = await client();
      for (const table of ['members', 'cohorts']) {
        const { data, error } = await api.from(table).select('*');
        expect({ name, table, error, data }).toEqual({ name, table, error: null, data: [] });
      }
    }
  });

  it('두 경우 모두 소식·Co-up·사진·정관·회비 테이블을 조회하면 행이 하나도 오지 않는다', async () => {
    // 행이 있는 상태에서 확인한다(정관 판은 초기 판, 회비 설정은 행이 없을 수 있다).
    const [bylawsRow] = await sql<{ n: number }[]>`select count(*)::int as n from bylaws_revisions`;
    expect(bylawsRow?.n).toBeGreaterThan(0);
    for (const { name, client } of clients) {
      const api = await client();
      for (const table of contentTables) {
        const { data, error } = await api.from(table).select('*');
        expect({ name, table, error, data }).toEqual({ name, table, error: null, data: [] });
      }
    }
  });

  it('두 경우 모두 소식·Co-up·사진·정관·회비 테이블에 삽입하면 RLS 위반(42501)으로 거부된다', async () => {
    const id = `it-rls-y-${suffix}`;
    const now = new Date().toISOString();
    const rows: Record<(typeof contentTables)[number], Record<string, unknown>> = {
      news_posts: { id, kind: 'press', title: '제목', source: '매체', date: '2026-01-01', created_at: now },
      coup_posts: { id, kind: 'achievement', title: '제목', result: '선정', achieved_on: '2026-01-01', created_at: now },
      coup_partners: { coup_id: contentId, member_id: memberId, position: 1 },
      coup_interests: { coup_id: contentId, member_id: memberId, created_at: now },
      activity_photos: { id, path: `activity-photos/${id}/f/original.jpg`, event_name: '행사', date: '2026-01-01', created_at: now },
      bylaws_revisions: { version: 99999, text: '정관', revised_at: now },
      dues_settings: { id: 'current', monthly_amount_won: 1, updated_at: now },
      dues_payments: { id, month: '2026-02', member_id: memberId, paid_at: now },
    };
    for (const { name, client } of clients) {
      const api = await client();
      for (const table of contentTables) {
        const { error } = await api.from(table).insert(rows[table]);
        expect({ name, table, code: error?.code }).toEqual({ name, table, code: '42501' });
      }
    }
    expect(await sql`select version from bylaws_revisions where version = 99999`).toHaveLength(0);
  });

  it('회원 행을 지우면 게시물은 남고 작성자만 NULL, 관심 표시·파트너는 삭제, 회비 기록은 회원 참조만 NULL이 된다', async () => {
    const otherId = `it-rls-member2-${suffix}`;
    await sql`
      insert into members (id, name, cohort_id, email, status, consent_at, created_at)
      values (${otherId}, '회원2', ${cohortId}, ${`it-rls-2-${suffix}@example.test`}, 'approved', now(), now())`;
    const postId = `it-rls-del-${suffix}`;
    await sql`insert into news_posts (id, kind, title, source, date, author_id, created_at)
      values (${postId}, 'press', '제목', '테스트매체', '2026-01-01', ${otherId}, now())`;
    await sql`insert into coup_posts (id, kind, title, result, achieved_on, author_id, created_at)
      values (${postId}, 'achievement', '제목', '선정', '2026-01-01', ${otherId}, now())`;
    await sql`insert into coup_partners (coup_id, member_id, position) values (${postId}, ${otherId}, 0)`;
    await sql`insert into coup_interests (coup_id, member_id, created_at) values (${postId}, ${otherId}, now())`;
    await sql`insert into dues_payments (id, month, member_id, paid_at) values (${postId}, '2026-01', ${otherId}, now())`;

    await sql`delete from members where id = ${otherId}`;

    expect(await sql`select author_id from news_posts where id = ${postId}`).toEqual([{ author_id: null }]);
    expect(await sql`select author_id from coup_posts where id = ${postId}`).toEqual([{ author_id: null }]);
    expect(await sql`select member_id from coup_partners where coup_id = ${postId}`).toHaveLength(0);
    expect(await sql`select member_id from coup_interests where coup_id = ${postId}`).toHaveLength(0);
    expect(await sql`select month, member_id from dues_payments where id = ${postId}`).toEqual([
      { month: '2026-01', member_id: null },
    ]);
  });

  it('두 경우 모두 삽입은 RLS 위반(42501)으로 거부된다', async () => {
    for (const { name, client } of clients) {
      const api = await client();
      const cohortInsert = await api.from('cohorts').insert({ id: `it-rls-x-${suffix}`, label: 'x', sort_order: 1 });
      const memberInsert = await api.from('members').insert({
        id: `it-rls-x-${suffix}`,
        name: '회원2',
        cohort_id: cohortId,
        email: `it-rls-x-${suffix}@example.test`,
        status: 'approved',
        is_admin: true,
        consent_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      });
      expect({ name, cohort: cohortInsert.error?.code, member: memberInsert.error?.code }).toEqual({
        name,
        cohort: '42501',
        member: '42501',
      });
    }
  });

  it('두 경우 모두 수정·삭제는 아무 행도 바꾸지 못한다', async () => {
    for (const { client } of clients) {
      const api = await client();
      await api.from('members').update({ is_admin: true, status: 'approved' }).eq('id', memberId);
      await api.from('members').delete().eq('id', memberId);
      await api.from('cohorts').delete().eq('id', cohortId);
    }
    const [row] = await sql<{ is_admin: boolean }[]>`select is_admin from members where id = ${memberId}`;
    expect(row).toEqual({ is_admin: false });
    expect(await sql`select id from cohorts where id = ${cohortId}`).toHaveLength(1);
    expect(await sql`select id from members where id like ${`it-rls-x-${suffix}`}`).toHaveLength(0);
  });
});
