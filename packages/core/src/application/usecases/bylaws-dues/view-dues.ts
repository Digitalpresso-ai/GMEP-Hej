import { duesPaymentRate, hasDuesAccount, type DuesPaymentRate } from '../../../domain/bylaws-dues/dues';
import { toYearMonth, type YearMonth } from '../../../domain/calendar-date';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';
import { toDuesSettingsOutput, type DuesSettingsOutput } from './dues-output';

export const viewDuesAction = 'dues.view' as const;

export type ViewDuesDeps = Pick<UseCaseDependencies, 'dues' | 'members' | 'clock'>;

export interface ViewDuesOutput {
  /** 이번 달(서비스 시각대 기준) */
  readonly month: YearMonth;
  readonly settings: DuesSettingsOutput;
  readonly hasAccount: boolean;
  /** 본인의 이번 달 납부 여부 */
  readonly mine: { readonly paid: boolean; readonly paidAt: Date | null };
  /** 현재 승인 동문 기준 이번 달 납부율 */
  readonly rate: DuesPaymentRate;
}

/** 회비 화면. 다른 회원의 납부 여부는 넣지 않고 본인 것과 집계만 돌려준다. */
export function createViewDues(deps: ViewDuesDeps): UseCase<void, ViewDuesOutput> {
  return {
    action: viewDuesAction,
    async execute(viewer) {
      authorize(viewer, viewDuesAction);
      const memberId = viewerMemberId(viewer);
      const month = toYearMonth(deps.clock.now());
      const [settings, approved, payments] = await Promise.all([
        deps.dues.findSettings(),
        deps.members.listApproved(),
        deps.dues.listPayments(month),
      ]);
      const own = payments.find((payment) => payment.memberId === memberId);
      return {
        month,
        settings: toDuesSettingsOutput(settings),
        hasAccount: hasDuesAccount(settings),
        mine: { paid: own !== undefined, paidAt: own?.paidAt ?? null },
        rate: duesPaymentRate(
          month,
          approved.map((member) => member.id),
          payments,
        ),
      };
    },
  };
}
