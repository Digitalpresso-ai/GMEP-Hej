import { sql } from 'drizzle-orm';
import type { Database } from './database';

export interface TableRowSecurity {
  readonly name: string;
  /** RLS가 켜져 있는지 */
  readonly enabled: boolean;
}

/**
 * public 스키마의 모든 테이블(분할 테이블 포함)과 RLS 활성 여부. 이름 오름차순.
 * migration을 적용한 뒤 Supabase Data API로 들어오는 요청이 모두 거부되는 상태인지 확인할 때 쓴다.
 */
export async function listPublicTableRowSecurity(db: Database): Promise<TableRowSecurity[]> {
  const result: unknown = await db.execute(sql`
    select c.relname as name, c.relrowsecurity as enabled
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p')
     order by c.relname`);
  // postgres.js는 행 배열을, PGlite는 { rows }를 돌려준다.
  const rows = (Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as { name: string; enabled: boolean }[];
  return rows.map((row) => ({ name: row.name, enabled: row.enabled === true }));
}
