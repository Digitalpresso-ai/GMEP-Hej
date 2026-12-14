import {
  newsOptionalFieldNames,
  type ListPostsOptions,
  type NewsCounts,
  type NewsPost,
  type NewsRepository,
  type PostVisibility,
} from '@gmep-hej/core';
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '../database';
import { newsPosts } from '../schema';
import { visibleOnly } from './post-query';

type NewsRow = typeof newsPosts.$inferSelect;
type NewsInsert = typeof newsPosts.$inferInsert;

export class DrizzleNewsRepository implements NewsRepository {
  constructor(private readonly db: Database) {}

  async list(options: ListPostsOptions): Promise<NewsPost[]> {
    // compareNews와 같은 순서. id는 인메모리 구현처럼 코드 단위로 비교하도록 C 정렬을 쓴다.
    const query = this.db
      .select()
      .from(newsPosts)
      .where(visibleOnly(newsPosts.hiddenAt, options))
      .orderBy(desc(newsPosts.date), desc(newsPosts.createdAt), sql`${newsPosts.id} collate "C"`)
      .$dynamic();
    const rows = options.limit === undefined ? await query : await query.limit(options.limit);
    return rows.map(toNewsPost);
  }

  async findById(id: string, visibility: PostVisibility): Promise<NewsPost | null> {
    const [row] = await this.db
      .select()
      .from(newsPosts)
      .where(and(eq(newsPosts.id, id), visibleOnly(newsPosts.hiddenAt, visibility)));
    return row ? toNewsPost(row) : null;
  }

  async save(post: NewsPost): Promise<void> {
    const { id, ...changes } = toRow(post);
    await this.db.insert(newsPosts).values({ id, ...changes }).onConflictDoUpdate({ target: newsPosts.id, set: changes });
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(newsPosts).where(eq(newsPosts.id, id));
  }

  async countByKind(): Promise<NewsCounts> {
    const rows = await this.db
      .select({ kind: newsPosts.kind, n: count() })
      .from(newsPosts)
      .where(isNull(newsPosts.hiddenAt))
      .groupBy(newsPosts.kind);
    const counts = { press: 0, investment: 0 };
    for (const row of rows) counts[row.kind] = row.n;
    return counts;
  }
}

/** 선택 항목의 NULL은 속성을 만들지 않는다. */
function toNewsPost(row: NewsRow): NewsPost {
  const post: NewsPost = {
    id: row.id,
    kind: row.kind,
    title: row.title,
    source: row.source,
    date: row.date,
    authorId: row.authorId,
    hiddenAt: row.hiddenAt,
    createdAt: row.createdAt,
  };
  for (const key of newsOptionalFieldNames) {
    const value = row[key];
    if (value !== null) post[key] = value;
  }
  return post;
}

/** 덮어쓸 때 이전 값을 지우기 위해 없는 선택 항목도 NULL로 채운다. */
function toRow(post: NewsPost): NewsInsert & { id: string } {
  const row: NewsInsert & { id: string } = {
    id: post.id,
    kind: post.kind,
    title: post.title,
    source: post.source,
    date: post.date,
    authorId: post.authorId,
    hiddenAt: post.hiddenAt,
    createdAt: post.createdAt,
  };
  for (const key of newsOptionalFieldNames) row[key] = post[key] ?? null;
  return row;
}
