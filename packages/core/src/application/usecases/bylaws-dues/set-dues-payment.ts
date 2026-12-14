import type { YearMonth } from '../../../domain/calendar-date';
import { Conflict, NotFound } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';

export const setDuesPaymentAction = 'admin.markDuesPaid' as const;

export type SetDuesPaymentDeps = Pick<UseCaseDependencies, 'dues' | 'members' | 'clock' | 'ids'>;

export interface SetDuesPaymentInput {
  readonly month: YearMonth;
  readonly memberId: string;
  /** true면 납부 표시, false면 해제 */
  readonly paid: boolean;
}

export interface SetDuesPaymentOutput {
  readonly month: YearMonth;
  readonly memberId: string;
  readonly paid: boolean;
  readonly paidAt: Date | null;
}

/**
 * 납부 표시와 해제. 표시는 승인 동문에게만 한다. 이미 표시된 달을 다시 표시하면 처음 기록을 그대로 둔다.
 * 해제는 회원 상태와 관계없이 그 달 기록을 지운다(승인 취소된 회원의 잘못된 표시를 지울 수 있게).
 */
export function createSetDuesPayment(deps: SetDuesPaymentDeps): UseCase<SetDuesPaymentInput, SetDuesPaymentOutput> {
  return {
    action: setDuesPaymentAction,
    async execute(viewer, input) {
      authorize(viewer, setDuesPaymentAction);
      const adminId = viewerMemberId(viewer);
      if (!input.paid) {
        await deps.dues.unmarkPaid(input.month, input.memberId);
        return { month: input.month, memberId: input.memberId, paid: false, paidAt: null };
      }
      const member = await deps.members.findById(input.memberId);
      if (member === null) throw new NotFound('회원을 찾을 수 없습니다.');
      if (member.status !== 'approved') throw new Conflict('승인된 동문만 납부를 표시할 수 있습니다.');
      await deps.dues.markPaid({
        id: deps.ids.next(),
        month: input.month,
        memberId: member.id,
        paidAt: deps.clock.now(),
        markedBy: adminId,
      });
      const saved = await deps.dues.findPayment(input.month, member.id);
      return { month: input.month, memberId: member.id, paid: saved !== null, paidAt: saved?.paidAt ?? null };
    },
  };
}
