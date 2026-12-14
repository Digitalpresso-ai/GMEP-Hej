import {
  Conflict,
  coupAchievementOptionalFieldNames,
  coupOpportunityOptionalFieldNames,
  type CoupAchievement,
  type CoupCounts,
  type CoupInterest,
  type CoupInterestRepository,
  type CoupOpportunity,
  type CoupPost,
  type CoupRepository,
  type ListCoupOpportunitiesOptions,
  type ListPostsOptions,
  type PostVisibility,
} from '@gmep-hej/core';
import { and, asc, count, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Database } from '../database';
import { findPgError, pgErrorCodes, runIsolated } from '../pg-error';
import { coupInterests, coupPartners, coupPosts } from '../schema';
import { visibleOnly } from './post-query';

type CoupRow = typeof coupPosts.$inferSelect;
type CoupInsert = typeof coupPosts.$inferInsert;

export class DrizzleCoupRepository implements CoupRepository {
  constructor(private readonly db: Database) {}

  async listOpportunities(options: ListCoupOpportunitiesOptions): Promise<CoupOpportunity[]> {
    // compareCoupOpportunities와 같은 순서: 모집 상태(enum 선언 순서) → 마감일(없으면 뒤) → 늦게 등록한 순 → id
    const query = this.db
      .select()
      .from(coupPosts)
      .where(
        and(
          eq(coupPosts.kind, 'opportunity'),
          visibleOnly(coupPosts.hiddenAt, options),
          options.recruitStatus === undefined ? undefined : eq(coupPosts.recruitStatus, options.recruitStatus),
        ),
      )
      .orderBy(
        asc(coupPosts.recruitStatus),
        sql`${coupPosts.deadline} asc nulls last`,
        desc(coupPosts.createdAt),
        sql`${coupPosts.id} collate "C"`,
      )
      .$dynamic();
    const rows = options.limit === undefined ? await query : await query.limit(options.limit);
    return rows.map((row) => toCoupPost(row, []) as CoupOpportunity);
  }

  async listAchievements(options: ListPostsOptions): Promise<CoupAchievement[]> {
    const query = this.db
      .select()
      .from(coupPosts)
      .where(and(eq(coupPosts.kind, 'achievement'), visibleOnly(coupPosts.hiddenAt, options)))
      .orderBy(desc(coupPosts.achievedOn), desc(coupPosts.createdAt), sql`${coupPosts.id} collate "C"`)
      .$dynamic();
    const rows = options.limit === undefined ? await query : await query.limit(options.limit);
    const partners = await this.partnersOf(rows.map((row) => row.id));
    return rows.map((row) => toCoupPost(row, partners.get(row.id) ?? []) as CoupAchievement);
  }

  async findById(id: string, visibility: PostVisibility): Promise<CoupPost | null> {
    const [row] = await this.db
      .select()
      .from(coupPosts)
      .where(and(eq(coupPosts.id, id), visibleOnly(coupPosts.hiddenAt, visibility)));
    if (!row) return null;
    const partners = row.kind === 'achievement' ? ((await this.partnersOf([row.id])).get(row.id) ?? []) : [];
    return toCoupPost(row, partners);
  }

  /** 게시물 행과 파트너 연결을 함께 바꾸므로 트랜잭션(이미 트랜잭션 안이면 savepoint)으로 실행한다. */
  async save(post: CoupPost): Promise<void> {
    const { id, ...changes } = toRow(post);
    const partnerIds = post.kind === 'achievement' ? post.partnerMemberIds : [];
    await this.db.transaction(async (tx) => {
      await tx.insert(coupPosts).values({ id, ...changes }).onConflictDoUpdate({ target: coupPosts.id, set: changes });
      await tx.delete(coupPartners).where(eq(coupPartners.coupId, id));
      if (partnerIds.length > 0) {
        await tx.insert(coupPartners).values(partnerIds.map((memberId, position) => ({ coupId: id, memberId, position })));
      }
    });
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(coupPosts).where(eq(coupPosts.id, id));
  }

  async countByKind(): Promise<CoupCounts> {
    const rows = await this.db
      .select({ kind: coupPosts.kind, n: count() })
      .from(coupPosts)
      .where(isNull(coupPosts.hiddenAt))
      .groupBy(coupPosts.kind);
    const counts = { opportunity: 0, achievement: 0 };
    for (const row of rows) counts[row.kind] = row.n;
    return counts;
  }

  private async partnersOf(coupIds: readonly string[]): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>();
    if (coupIds.length === 0) return result;
    const rows = await this.db
      .select()
      .from(coupPartners)
      .where(inArray(coupPartners.coupId, [...coupIds]))
      .orderBy(asc(coupPartners.coupId), asc(coupPartners.position));
    for (const row of rows) {
      const list = result.get(row.coupId);
      if (list) list.push(row.memberId);
      else result.set(row.coupId, [row.memberId]);
    }
    return result;
  }
}

// check 제약(coup_posts_kind_fields)이 구분별 필수 열을 보장하므로 아래의 ! 단언은 DB 값과 맞다.
function toCoupPost(row: CoupRow, partnerMemberIds: string[]): CoupPost {
  const base = {
    id: row.id,
    title: row.title,
    authorId: row.authorId,
    hiddenAt: row.hiddenAt,
    createdAt: row.createdAt,
  };
  if (row.kind === 'opportunity') {
    const post: CoupOpportunity = {
      ...base,
      kind: 'opportunity',
      category: row.category!,
      recruitStatus: row.recruitStatus!,
      partnerWanted: row.partnerWanted!,
    };
    for (const key of coupOpportunityOptionalFieldNames) {
      const value = row[key];
      if (value !== null) post[key] = value;
    }
    return post;
  }
  const post: CoupAchievement = {
    ...base,
    kind: 'achievement',
    result: row.result!,
    date: row.achievedOn!,
    partnerMemberIds,
    photoPath: row.photoPath,
  };
  for (const key of coupAchievementOptionalFieldNames) {
    const value = row[key];
    if (value !== null) post[key] = value;
  }
  return post;
}

/** 덮어쓸 때 이전 값을 지우기 위해 다른 구분의 열과 없는 선택 항목도 NULL로 채운다. */
function toRow(post: CoupPost): CoupInsert & { id: string } {
  const empty = {
    description: null,
    url: null,
    category: null,
    recruitStatus: null,
    partnerWanted: null,
    program: null,
    deadline: null,
    ourRole: null,
    budget: null,
    result: null,
    achievedOn: null,
    externalPartners: null,
    photoPath: null,
  };
  const base = {
    ...empty,
    id: post.id,
    kind: post.kind,
    title: post.title,
    authorId: post.authorId,
    hiddenAt: post.hiddenAt,
    createdAt: post.createdAt,
  };
  if (post.kind === 'opportunity') {
    const row: CoupInsert & { id: string } = {
      ...base,
      category: post.category,
      recruitStatus: post.recruitStatus,
      partnerWanted: post.partnerWanted,
    };
    for (const key of coupOpportunityOptionalFieldNames) row[key] = post[key] ?? null;
    return row;
  }
  const row: CoupInsert & { id: string } = { ...base, result: post.result, achievedOn: post.date, photoPath: post.photoPath };
  for (const key of coupAchievementOptionalFieldNames) row[key] = post[key] ?? null;
  return row;
}

const interestPrimaryKey = 'coup_interests_pk';

export class DrizzleCoupInterestRepository implements CoupInterestRepository {
  constructor(private readonly db: Database) {}

  async add(interest: CoupInterest): Promise<void> {
    try {
      await runIsolated(this.db, (db) => db.insert(coupInterests).values({ ...interest }));
    } catch (error) {
      const pgError = findPgError(error);
      if (pgError?.code === pgErrorCodes.uniqueViolation && pgError.constraint === interestPrimaryKey) {
        throw new Conflict('이미 관심을 표시했습니다.');
      }
      throw error;
    }
  }

  async remove(coupId: string, memberId: string): Promise<void> {
    await this.db
      .delete(coupInterests)
      .where(and(eq(coupInterests.coupId, coupId), eq(coupInterests.memberId, memberId)));
  }

  async exists(coupId: string, memberId: string): Promise<boolean> {
    const rows = await this.db
      .select({ coupId: coupInterests.coupId })
      .from(coupInterests)
      .where(and(eq(coupInterests.coupId, coupId), eq(coupInterests.memberId, memberId)));
    return rows.length > 0;
  }

  async listByCoup(coupId: string): Promise<CoupInterest[]> {
    return this.db
      .select()
      .from(coupInterests)
      .where(eq(coupInterests.coupId, coupId))
      .orderBy(asc(coupInterests.createdAt), sql`${coupInterests.memberId} collate "C"`);
  }

  async countByCoups(coupIds: readonly string[]): Promise<ReadonlyMap<string, number>> {
    const counts = new Map(coupIds.map((id) => [id, 0]));
    if (coupIds.length === 0) return counts;
    const rows = await this.db
      .select({ coupId: coupInterests.coupId, n: count() })
      .from(coupInterests)
      .where(inArray(coupInterests.coupId, [...coupIds]))
      .groupBy(coupInterests.coupId);
    for (const row of rows) counts.set(row.coupId, row.n);
    return counts;
  }

  async listCoupIdsByMember(memberId: string): Promise<string[]> {
    const rows = await this.db
      .select({ coupId: coupInterests.coupId })
      .from(coupInterests)
      .where(eq(coupInterests.memberId, memberId))
      .orderBy(sql`${coupInterests.coupId} collate "C"`);
    return rows.map((row) => row.coupId);
  }
}
