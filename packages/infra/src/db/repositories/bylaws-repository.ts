import { Conflict, type BylawsRevision, type BylawsRepository } from '@gmep-hej/core';
import { desc, eq } from 'drizzle-orm';
import type { Database } from '../database';
import { findPgError, pgErrorCodes, runIsolated } from '../pg-error';
import { bylawsRevisions } from '../schema';

type RevisionRow = typeof bylawsRevisions.$inferSelect;

export class DrizzleBylawsRepository implements BylawsRepository {
  constructor(private readonly db: Database) {}

  async findLatest(): Promise<BylawsRevision | null> {
    const [row] = await this.db.select().from(bylawsRevisions).orderBy(desc(bylawsRevisions.version)).limit(1);
    return row ? toRevision(row) : null;
  }

  async findByVersion(version: number): Promise<BylawsRevision | null> {
    const [row] = await this.db.select().from(bylawsRevisions).where(eq(bylawsRevisions.version, version));
    return row ? toRevision(row) : null;
  }

  async listRevisions(): Promise<BylawsRevision[]> {
    const rows = await this.db.select().from(bylawsRevisions).orderBy(desc(bylawsRevisions.version));
    return rows.map(toRevision);
  }

  async add(revision: BylawsRevision): Promise<void> {
    try {
      await runIsolated(this.db, (db) =>
        db.insert(bylawsRevisions).values({
          version: revision.version,
          text: revision.text,
          revisionNote: revision.revisionNote ?? null,
          revisedAt: revision.revisedAt,
          revisedBy: revision.revisedBy,
        }),
      );
    } catch (error) {
      // 이 테이블의 unique 제약은 기본키(version) 하나뿐이다.
      if (findPgError(error)?.code === pgErrorCodes.uniqueViolation) {
        throw new Conflict('다른 관리자가 먼저 정관을 개정했습니다.');
      }
      throw error;
    }
  }
}

function toRevision(row: RevisionRow): BylawsRevision {
  return {
    version: row.version,
    text: row.text,
    revisedAt: row.revisedAt,
    revisedBy: row.revisedBy,
    ...(row.revisionNote === null ? {} : { revisionNote: row.revisionNote }),
  };
}
