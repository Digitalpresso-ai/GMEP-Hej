import { duesPaymentRate, type DuesPaymentRate } from '../../../domain/bylaws-dues/dues';
import { toYearMonth, type YearMonth } from '../../../domain/calendar-date';
import { authorize } from '../../../domain/policy';
import { cohortLabelOf, loadCohortLabels } from '../members/member-output';
import type { UseCase, UseCaseDependencies } from '../types';

export const listDuesPaymentsAction = 'admin.listDuesPayments' as const;

export type ListDuesPaymentsDeps = Pick<UseCaseDependencies, 'dues' | 'members' | 'cohorts' | 'clock'>;

export interface ListDuesPaymentsInput {
  /** 생략하면 이번 달 */
  readonly month?: YearMonth;
}

/** 납부 체크 목록의 한 줄. 연락처는 넣지 않는다. */
export interface DuesPaymentRowOutput {
  readonly memberId: string;
  readonly name: string;
  readonly company?: string;
  readonly cohortLabel: string;
  readonly paid: boolean;
  readonly paidAt: Date | null;
}

export interface ListDuesPaymentsOutput {
  readonly month: YearMonth;
  readonly members: DuesPaymentRowOutput[];
  readonly rate: DuesPaymentRate;
}

const byName = new Intl.Collator('ko');

/** 관리 화면의 월별 납부 체크. 대상은 현재 승인 동문(관리자 포함)이고 이름순이다. */
export function createListDuesPayments(
  deps: ListDuesPaymentsDeps,
): UseCase<ListDuesPaymentsInput, ListDuesPaymentsOutput> {
  return {
    action: listDuesPaymentsAction,
    async execute(viewer, input) {
      authorize(viewer, listDuesPaymentsAction);
      const month = input.month ?? toYearMonth(deps.clock.now());
      const [approved, payments, labels] = await Promise.all([
        deps.members.listApproved(),
        deps.dues.listPayments(month),
        loadCohortLabels(deps.cohorts),
      ]);
      const paidAt = new Map(
        payments.flatMap((payment) => (payment.memberId === null ? [] : [[payment.memberId, payment.paidAt] as const])),
      );
      const members = [...approved]
        .sort((a, b) => byName.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .map((member) => ({
          memberId: member.id,
          name: member.name,
          cohortLabel: cohortLabelOf(labels, member.cohortId),
          paid: paidAt.has(member.id),
          paidAt: paidAt.get(member.id) ?? null,
          ...(member.company !== undefined && { company: member.company }),
        }));
      return {
        month,
        members,
        rate: duesPaymentRate(
          month,
          approved.map((member) => member.id),
          payments,
        ),
      };
    },
  };
}
