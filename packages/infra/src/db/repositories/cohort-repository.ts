import { Conflict, type Cohort, type CohortRepository } from '@gmep-hej/core';
import { asc, eq, sql } from 'drizzle-orm';
import type { Database } from '../database';
import { findPgError, pgErrorCodes, runIsolated } from '../pg-error';
import { cohorts } from '../schema';

export class DrizzleCohortRepository implements CohortRepository {
  constructor(private readonly db: Database) {}

  async list(): Promise<Cohort[]> {
    // compareCohorts는 id를 코드 단위로 비교한다. DB 기본 정렬 규칙과 달라질 수 있어 C 정렬로 맞춘다.
    const rows = await this.db
      .select()
      .from(cohorts)
      .orderBy(asc(cohorts.sortOrder), sql`${cohorts.id} collate "C"`);
    return rows.map(toCohort);
  }

  async findById(id: string): Promise<Cohort | null> {
    const [row] = await this.db.select().from(cohorts).where(eq(cohorts.id, id));
    return row ? toCohort(row) : null;
  }

  async save(cohort: Cohort): Promise<void> {
    const values = { id: cohort.id, label: cohort.label, sortOrder: cohort.sortOrder };
    await this.db
      .insert(cohorts)
      .values(values)
      .onConflictDoUpdate({ target: cohorts.id, set: { label: values.label, sortOrder: values.sortOrder } });
  }

  async delete(id: string): Promise<void> {
    try {
      await runIsolated(this.db, (db) => db.delete(cohorts).where(eq(cohorts.id, id)));
    } catch (error) {
      // members.cohort_id 외래키(restrict)가 회원이 있는 기수의 삭제를 막는다.
      const code = findPgError(error)?.code;
      if (code === pgErrorCodes.restrictViolation || code === pgErrorCodes.foreignKeyViolation) {
        throw new Conflict('회원이 있는 기수는 삭제할 수 없습니다.');
      }
      throw error;
    }
  }
}

function toCohort(row: typeof cohorts.$inferSelect): Cohort {
  return { id: row.id, label: row.label, sortOrder: row.sortOrder };
}
