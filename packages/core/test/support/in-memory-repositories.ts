import { compareCohorts, type Cohort } from '../../src/domain/cohort';
import type { CohortRepository } from '../../src/domain/cohort-repository';
import { Conflict } from '../../src/domain/errors';
import type { Member } from '../../src/domain/member';
import type { MemberRepository } from '../../src/domain/member-repository';

// 저장한 값과 돌려준 값을 복사해, 호출한 쪽이 객체를 고쳐도 저장된 값이 바뀌지 않게 한다(DB 구현과 같은 동작).

function cloneMember(member: Member): Member {
  return {
    ...member,
    consentAt: new Date(member.consentAt),
    createdAt: new Date(member.createdAt),
    approvedAt: member.approvedAt === null ? null : new Date(member.approvedAt),
  };
}

function compareByCreatedAt(a: Member, b: Member): number {
  const diff = a.createdAt.getTime() - b.createdAt.getTime();
  if (diff !== 0) return diff;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export class InMemoryMemberRepository implements MemberRepository {
  private readonly rows = new Map<string, Member>();
  private readonly deleteListeners: ((memberId: string) => void)[] = [];

  /**
   * 회원 삭제 뒤에 실행할 동작을 등록한다. DB의 외래키 삭제 규칙(작성자 SET NULL, 관심 표시 CASCADE 등)을
   * 인메모리 구현에서 같게 만들 때 쓴다. createInMemoryDependencies가 영역별 저장소를 연결한다.
   */
  onDelete(listener: (memberId: string) => void): void {
    this.deleteListeners.push(listener);
  }

  constructor(initial: readonly Member[] = []) {
    for (const member of initial) this.rows.set(member.id, cloneMember(member));
  }

  /** 테스트에서 저장된 값을 확인할 때 쓴다. */
  all(): Member[] {
    return [...this.rows.values()].sort(compareByCreatedAt).map(cloneMember);
  }

  async findById(id: string): Promise<Member | null> {
    const member = this.rows.get(id);
    return member ? cloneMember(member) : null;
  }

  async findByEmail(email: string): Promise<Member | null> {
    const member = [...this.rows.values()].find((row) => row.email === email);
    return member ? cloneMember(member) : null;
  }

  async listApproved(): Promise<Member[]> {
    return this.where((m) => m.status === 'approved');
  }

  async listApplications(): Promise<Member[]> {
    return this.where((m) => m.status === 'pending' || m.status === 'rejected');
  }

  async countApproved(): Promise<number> {
    return this.where((m) => m.status === 'approved').length;
  }

  async countPending(): Promise<number> {
    return this.where((m) => m.status === 'pending').length;
  }

  async countAdmins(): Promise<number> {
    return this.where((m) => m.status === 'approved' && m.isAdmin).length;
  }

  async save(member: Member): Promise<void> {
    const sameEmail = [...this.rows.values()].find((row) => row.email === member.email && row.id !== member.id);
    if (sameEmail) throw new Conflict('이미 가입한 이메일입니다.');
    this.rows.set(member.id, cloneMember(member));
  }

  async delete(id: string): Promise<void> {
    if (!this.rows.delete(id)) return;
    for (const listener of this.deleteListeners) listener(id);
  }

  private where(predicate: (member: Member) => boolean): Member[] {
    return [...this.rows.values()].filter(predicate).sort(compareByCreatedAt).map(cloneMember);
  }
}

export class InMemoryCohortRepository implements CohortRepository {
  private readonly rows = new Map<string, Cohort>();

  constructor(initial: readonly Cohort[] = []) {
    for (const cohort of initial) this.rows.set(cohort.id, { ...cohort });
  }

  async list(): Promise<Cohort[]> {
    return [...this.rows.values()].sort(compareCohorts).map((cohort) => ({ ...cohort }));
  }

  async findById(id: string): Promise<Cohort | null> {
    const cohort = this.rows.get(id);
    return cohort ? { ...cohort } : null;
  }

  async save(cohort: Cohort): Promise<void> {
    this.rows.set(cohort.id, { ...cohort });
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }
}
