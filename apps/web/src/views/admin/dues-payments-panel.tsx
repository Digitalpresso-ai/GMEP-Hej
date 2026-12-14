import type { DuesPaymentListResponse, DuesPaymentRow } from '@gmep-hej/contracts';
import { useMemo, useState } from 'react';
import { listDuesPayments, setDuesPayment } from '../../api/bylaws-dues';
import { ApiError } from '../../api/client';
import { EmptyState } from '../../components/empty-state';
import { Toolbar, ToolbarInput } from '../../components/field';
import { SectionHeader } from '../../components/layout';
import { useToast } from '../../components/toast';
import { failureOf } from '../../forms/validation';
import { useSession } from '../../session/session';
import { shiftMonth, yearMonthLabel } from '../dues/dues-format';
import { useAdminLoad } from './admin-load';
import { LoadState } from './admin-load-state';

const monthFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' });

/** 한국 시각 기준 이번 달 'YYYY-MM' */
export function currentMonth(now: Date = new Date()): string {
  return monthFormat.format(now).slice(0, 7);
}

/** 시안의 회비 월 선택지: 다음 달부터 11개월 전까지, 최근 달이 위 */
export function monthOptions(month: string): string[] {
  return Array.from({ length: 13 }, (_, index) => shiftMonth(month, 1 - index));
}

function withPaid(list: DuesPaymentListResponse, memberId: string, paid: boolean, paidAt: string | null): DuesPaymentListResponse {
  const members = list.members.map((row) => (row.memberId === memberId ? { ...row, paid, paidAt } : row));
  const paidCount = members.filter((row) => row.paid).length;
  const memberCount = list.rate.memberCount;
  const percent = memberCount === 0 ? 0 : Math.round((paidCount / memberCount) * 100);
  return { ...list, members, rate: { ...list.rate, paidCount, percent } };
}

/** 시안 관리 화면 '승인된 동문'의 회비 체크: 월을 골라 동문별 납부를 표시·해제한다. */
export function DuesPaymentsPanel() {
  const toast = useToast();
  const { refresh } = useSession();
  const thisMonth = useMemo(() => currentMonth(), []);
  const [month, setMonth] = useState(thisMonth);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const { data, error, reload, setData } = useAdminLoad((signal) => listDuesPayments(month, signal), [month]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const members = data?.month === month ? data.members : [];
    return members.filter((row) => !q || `${row.name} ${row.company ?? ''}`.toLowerCase().includes(q));
  }, [data, month, query]);

  async function toggle(row: DuesPaymentRow, paid: boolean) {
    setBusy((prev) => new Set(prev).add(row.memberId));
    try {
      const result = await setDuesPayment(month, row.memberId, paid);
      setData((prev) => (prev && prev.month === result.month ? withPaid(prev, row.memberId, result.paid, result.paidAt) : prev));
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
      toast(failureOf(cause).message ?? '처리하지 못했습니다');
    } finally {
      setBusy((prev) => {
        const next = new Set(prev);
        next.delete(row.memberId);
        return next;
      });
    }
  }

  const monthSelect = (
    <label className="flex items-center gap-1.5 text-[14px] font-semibold">
      회비 월
      <select
        value={month}
        onChange={(event) => setMonth(event.target.value)}
        className="min-h-9 rounded-md border-[1.5px] border-line bg-panel px-1.5"
      >
        {monthOptions(thisMonth).map((value) => (
          <option key={value} value={value}>
            {yearMonthLabel(value)}
          </option>
        ))}
      </select>
    </label>
  );

  const loaded = data?.month === month ? data : null;

  return (
    <section aria-label="회비 납부 체크">
      <SectionHeader title={`승인된 동문 ${loaded ? `(${loaded.members.length})` : ''}`.trim()} aside={monthSelect} />
      {loaded ? (
        <p className="mt-3 text-[14px] text-mute">
          {yearMonthLabel(loaded.month)} 납부율 {loaded.rate.percent}% · 승인된 동문 {loaded.rate.memberCount}명 중{' '}
          {loaded.rate.paidCount}명 납부
        </p>
      ) : null}
      <Toolbar className="mt-3">
        <ToolbarInput
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="이름·회사 검색"
          aria-label="승인된 동문 검색"
        />
      </Toolbar>
      {!loaded ? (
        <LoadState error={error} onRetry={reload} />
      ) : rows.length === 0 ? (
        <EmptyState>{loaded.members.length === 0 ? '승인된 동문이 없습니다.' : '검색 결과가 없습니다.'}</EmptyState>
      ) : (
        <ul aria-label={`${yearMonthLabel(month)} 회비 납부`}>
          {rows.map((row) => (
            <li key={row.memberId} className="flex flex-wrap items-center gap-3 border-b border-line py-3.5">
              <div className="flex-[1_1_180px]">
                <b className="block">{row.name}</b>
                <small className="text-[14px] text-mute">{[row.company, row.cohortLabel].filter(Boolean).join(' · ')}</small>
              </div>
              <label className="flex min-h-10 items-center gap-1.5 text-[14px] font-semibold">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={row.paid}
                  disabled={busy.has(row.memberId)}
                  onChange={(event) => void toggle(row, event.target.checked)}
                  aria-label={`${row.name} ${yearMonthLabel(month)} 회비 납부`}
                />
                회비
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
