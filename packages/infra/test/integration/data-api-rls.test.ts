import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServerClient } from '../../src/supabase';

// 완료 기준 "승인 전 사용자가 명부·연락처를 API로도 조회 불가"의 DB 쪽 확인이다.
// 브라우저가 Supabase Data API(PostgREST)에 publishable key로 직접 요청해도 members·cohorts의 데이터를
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
