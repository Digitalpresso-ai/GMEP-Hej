import type { YearMonth } from '../calendar-date';
import type { DuesPayment, DuesSettings } from './dues';

/** 구현이 지킬 동작은 test/support의 defineDuesRepositoryContract가 기준이다. */
export interface DuesRepository {
  /** 관리자가 저장한 적이 없으면 null */
  findSettings(): Promise<DuesSettings | null>;
  /** 설정은 하나뿐이다. 저장하면 이전 값을 덮어쓴다. 없는 선택 항목은 지워진다. */
  saveSettings(settings: DuesSettings): Promise<void>;
  /** 그 달의 납부 기록. 탈퇴한 회원의 기록(memberId null)도 포함한다. paidAt 오름차순, 같으면 id 오름차순 */
  listPayments(month: YearMonth): Promise<DuesPayment[]>;
  findPayment(month: YearMonth, memberId: string): Promise<DuesPayment | null>;
  /**
   * 납부 표시. 같은 달·같은 회원의 기록이 이미 있으면 기존 기록을 그대로 둔다(두 번 눌러도 결과가 같다).
   * memberId는 있는 회원이어야 한다.
   */
  markPaid(payment: DuesPayment): Promise<void>;
  /** 납부 표시 해제. 기록이 없어도 성공한다. */
  unmarkPaid(month: YearMonth, memberId: string): Promise<void>;
}
