import {
  Conflict,
  memberOptionalFieldNames,
  type Member,
  type MemberRepository,
  type MemberStatus,
} from '@gmep-hej/core';
import { and, asc, count, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../database';
import { findPgError, inTransaction, pgErrorCodes, runIsolated } from '../pg-error';
import { members } from '../schema';

type MemberRow = typeof members.$inferSelect;
type MemberInsert = typeof members.$inferInsert;

const emailUniqueConstraint = 'members_email_unique';

export class DrizzleMemberRepository implements MemberRepository {
  constructor(private readonly db: Database) {}

  async findById(id: string): Promise<Member | null> {
    const [row] = await this.db.select().from(members).where(eq(members.id, id));
    return row ? toMember(row) : null;
  }

  async findByEmail(email: string): Promise<Member | null> {
    const [row] = await this.db.select().from(members).where(eq(members.email, email));
    return row ? toMember(row) : null;
  }

  listApproved(): Promise<Member[]> {
    return this.list(eq(members.status, 'approved'));
  }

  listApplications(): Promise<Member[]> {
    return this.list(inArray(members.status, ['pending', 'rejected'] satisfies MemberStatus[]));
  }

  countApproved(): Promise<number> {
    return this.count(eq(members.status, 'approved'));
  }

  countPending(): Promise<number> {
    return this.count(eq(members.status, 'pending'));
  }

  /**
   * 트랜잭션 안에서는 관리자 행을 SELECT ... FOR UPDATE로 잠근 뒤 센다.
   * 두 관리자가 동시에 서로를 해제하면 뒤에 온 트랜잭션이 앞 트랜잭션의 커밋까지 기다렸다가
   * 바뀐 행으로 다시 세므로 관리자가 0명이 되지 않는다. 잠금 순서를 id로 고정해 교착을 피한다.
   * 트랜잭션 밖(목록 화면의 숫자 등)에서는 잠그지 않고 센다.
   */
  async countAdmins(): Promise<number> {
    const isAdmin = and(eq(members.status, 'approved'), eq(members.isAdmin, true));
    if (!inTransaction(this.db)) return this.count(isAdmin);
    const rows = await this.db
      .select({ id: members.id })
      .from(members)
      .where(isAdmin)
      .orderBy(sql`${members.id} collate "C"`)
      .for('update');
    return rows.length;
  }

  async save(member: Member): Promise<void> {
    const { id, ...changes } = toRow(member);
    try {
      await runIsolated(this.db, (db) =>
        db
          .insert(members)
          .values({ id, ...changes })
          .onConflictDoUpdate({ target: members.id, set: changes }),
      );
    } catch (error) {
      const pgError = findPgError(error);
      if (pgError?.code === pgErrorCodes.uniqueViolation && pgError.constraint === emailUniqueConstraint) {
        throw new Conflict('이미 가입한 이메일입니다.');
      }
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(members).where(eq(members.id, id));
  }

  private async list(where: SQL | undefined): Promise<Member[]> {
    // 인메모리 구현과 같이 id를 코드 단위로 비교하도록 C 정렬을 쓴다.
    const rows = await this.db
      .select()
      .from(members)
      .where(where)
      .orderBy(asc(members.createdAt), sql`${members.id} collate "C"`);
    return rows.map(toMember);
  }

  private async count(where: SQL | undefined): Promise<number> {
    const [row] = await this.db.select({ n: count() }).from(members).where(where);
    return row?.n ?? 0;
  }
}

/** 선택 항목의 NULL은 속성을 만들지 않는다. core가 값 없음을 속성 없음으로 표현한다. */
function toMember(row: MemberRow): Member {
  const member: Member = {
    id: row.id,
    name: row.name,
    cohortId: row.cohortId,
    email: row.email,
    photoPath: row.photoPath,
    status: row.status,
    isAdmin: row.isAdmin,
    consentAt: row.consentAt,
    createdAt: row.createdAt,
    approvedAt: row.approvedAt,
    approvedBy: row.approvedBy,
  };
  for (const key of memberOptionalFieldNames) {
    const value = row[key];
    if (value !== null) member[key] = value;
  }
  return member;
}

/** 없는 선택 항목은 NULL로 저장한다. 덮어쓸 때 이전 값을 지우기 위해 모든 열을 채운다. */
function toRow(member: Member): MemberInsert & { id: string } {
  const row: MemberInsert & { id: string } = {
    id: member.id,
    name: member.name,
    cohortId: member.cohortId,
    email: member.email,
    photoPath: member.photoPath,
    status: member.status,
    isAdmin: member.isAdmin,
    consentAt: member.consentAt,
    createdAt: member.createdAt,
    approvedAt: member.approvedAt,
    approvedBy: member.approvedBy,
  };
  for (const key of memberOptionalFieldNames) row[key] = member[key] ?? null;
  return row;
}
