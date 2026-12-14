import { integer, pgTable, text } from 'drizzle-orm/pg-core';

// 모든 테이블에 enableRLS()를 붙이고 정책은 만들지 않는다. Supabase Data API 요청을 전부 거부하기 위한 설정이다.
export const cohorts = pgTable('cohorts', {
  id: text('id').primaryKey(),
  label: text('label').notNull(),
  sortOrder: integer('sort_order').notNull(),
}).enableRLS();
