import type { YearMonth } from '../../../src/domain/calendar-date';
import type { BylawsRevision } from '../../../src/domain/bylaws-dues/bylaws';
import type { BylawsRepository } from '../../../src/domain/bylaws-dues/bylaws-repository';
import type { DuesPayment, DuesSettings } from '../../../src/domain/bylaws-dues/dues';
import type { DuesRepository } from '../../../src/domain/bylaws-dues/dues-repository';
import { Conflict } from '../../../src/domain/errors';
import { compareIds } from '../../../src/domain/post';
import { withoutUndefined } from '../without-undefined';

function cloneRevision(revision: BylawsRevision): BylawsRevision {
  return { ...withoutUndefined(revision), revisedAt: new Date(revision.revisedAt) };
}

export class InMemoryBylawsRepository implements BylawsRepository {
  private readonly rows = new Map<number, BylawsRevision>();

  constructor(initial: readonly BylawsRevision[] = []) {
    for (const revision of initial) this.rows.set(revision.version, cloneRevision(revision));
  }

  async findLatest(): Promise<BylawsRevision | null> {
    return (await this.listRevisions())[0] ?? null;
  }

  async findByVersion(version: number): Promise<BylawsRevision | null> {
    const revision = this.rows.get(version);
    return revision ? cloneRevision(revision) : null;
  }

  async listRevisions(): Promise<BylawsRevision[]> {
    return [...this.rows.values()].sort((a, b) => b.version - a.version).map(cloneRevision);
  }

  async add(revision: BylawsRevision): Promise<void> {
    if (this.rows.has(revision.version)) throw new Conflict('다른 관리자가 먼저 정관을 개정했습니다.');
    this.rows.set(revision.version, cloneRevision(revision));
  }

  /** 회원 삭제: 판은 남기고 개정한 관리자만 비운다(bylaws_revisions.revised_by ON DELETE SET NULL). */
  detachMember(memberId: string): void {
    for (const [version, revision] of this.rows) {
      if (revision.revisedBy === memberId) this.rows.set(version, { ...revision, revisedBy: null });
    }
  }
}

function cloneSettings(settings: DuesSettings): DuesSettings {
  return { ...withoutUndefined(settings), updatedAt: new Date(settings.updatedAt) };
}

function clonePayment(payment: DuesPayment): DuesPayment {
  return { ...payment, paidAt: new Date(payment.paidAt) };
}

function comparePayments(a: DuesPayment, b: DuesPayment): number {
  return a.paidAt.getTime() - b.paidAt.getTime() || compareIds(a.id, b.id);
}

export class InMemoryDuesRepository implements DuesRepository {
  private settings: DuesSettings | null = null;
  private readonly payments = new Map<string, DuesPayment>();

  /** 테스트에서 저장된 값을 확인할 때 쓴다. 모든 달, comparePayments 순서 */
  allPayments(): DuesPayment[] {
    return [...this.payments.values()].sort(comparePayments).map(clonePayment);
  }

  async findSettings(): Promise<DuesSettings | null> {
    return this.settings ? cloneSettings(this.settings) : null;
  }

  async saveSettings(settings: DuesSettings): Promise<void> {
    this.settings = cloneSettings(settings);
  }

  async listPayments(month: YearMonth): Promise<DuesPayment[]> {
    return this.allPayments().filter((payment) => payment.month === month);
  }

  async findPayment(month: YearMonth, memberId: string): Promise<DuesPayment | null> {
    const payment = this.find(month, memberId);
    return payment ? clonePayment(payment) : null;
  }

  async markPaid(payment: DuesPayment): Promise<void> {
    if (payment.memberId !== null && this.find(payment.month, payment.memberId)) return;
    this.payments.set(payment.id, clonePayment(payment));
  }

  async unmarkPaid(month: YearMonth, memberId: string): Promise<void> {
    const payment = this.find(month, memberId);
    if (payment) this.payments.delete(payment.id);
  }

  /** 회원 삭제: 기록은 남기고 회원·표시한 관리자·설정을 저장한 관리자 참조만 비운다(ON DELETE SET NULL). */
  detachMember(memberId: string): void {
    for (const [id, payment] of this.payments) {
      if (payment.memberId === memberId || payment.markedBy === memberId) {
        this.payments.set(id, {
          ...payment,
          memberId: payment.memberId === memberId ? null : payment.memberId,
          markedBy: payment.markedBy === memberId ? null : payment.markedBy,
        });
      }
    }
    if (this.settings?.updatedBy === memberId) this.settings = { ...this.settings, updatedBy: null };
  }

  private find(month: YearMonth, memberId: string): DuesPayment | undefined {
    return [...this.payments.values()].find((payment) => payment.month === month && payment.memberId === memberId);
  }
}

export interface InMemoryBylawsDuesRepositories {
  readonly bylaws: InMemoryBylawsRepository;
  readonly dues: InMemoryDuesRepository;
}

/** 빈 저장소를 만들고 DB의 삭제 규칙과 같게 회원 삭제에 연결한다. */
export function createInMemoryBylawsDuesRepositories(members: {
  onDelete(listener: (memberId: string) => void): void;
}): InMemoryBylawsDuesRepositories {
  const bylaws = new InMemoryBylawsRepository();
  const dues = new InMemoryDuesRepository();
  members.onDelete((memberId) => {
    bylaws.detachMember(memberId);
    dues.detachMember(memberId);
  });
  return { bylaws, dues };
}
