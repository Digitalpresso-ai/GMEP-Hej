import type { DuesViewResponse } from '@gmep-hej/contracts';
import { useEffect, useState, type ReactNode } from 'react';
import { getDues } from '../../api/bylaws-dues';
import { ApiError } from '../../api/client';
import { Button, IconButton } from '../../components/button';
import { Card } from '../../components/card';
import { cx } from '../../components/cx';
import { EmptyState } from '../../components/empty-state';
import { FormActions, FormError } from '../../components/field';
import { Page, PageHeader } from '../../components/layout';
import { useToast } from '../../components/toast';
import { failureOf, isAbort } from '../../forms/validation';
import { isAdmin, useSession } from '../../session/session';
import { AccessGate } from '../../shell/access-gate';
import { formatWon, yearMonthLabel } from './dues-format';

function Bill({ dues, admin }: { dues: DuesViewResponse; admin: boolean }) {
  const toast = useToast();
  const { settings } = dues;
  const account = settings.accountNumber;

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast('계좌번호를 복사했습니다');
    } catch {
      toast('복사하지 못했습니다');
    }
  }

  const rows: [string, ReactNode][] = [
    ['은행', settings.bankName],
    [
      '계좌번호',
      account ? (
        <>
          <span>{account}</span>{' '}
          <IconButton onClick={() => void copy(account)} aria-label="계좌번호 복사">
            복사
          </IconButton>
        </>
      ) : null,
    ],
    ['예금주', settings.accountHolder],
    ['입금자명', settings.depositorNameRule],
    ['납부일', settings.dueDescription],
    ['안내', settings.notice],
  ];

  return (
    <div className="overflow-hidden rounded-xl border-[1.5px] border-ink bg-panel">
      <div className="bg-ink px-[clamp(18px,4vw,32px)] py-6 text-bg">
        <span className="font-semibold opacity-75">월회비</span>
        <b className="mt-1 block text-[clamp(36px,5vw,52px)] leading-[1.05] font-extrabold">
          {formatWon(settings.monthlyAmountWon)}
        </b>
      </div>
      {dues.hasAccount ? (
        <dl className="m-0 grid grid-cols-[7em_minmax(0,1fr)] gap-x-4 gap-y-3 px-[clamp(18px,4vw,32px)] py-[22px]">
          {rows
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-mute">{label}</dt>
                <dd className="m-0 font-semibold [overflow-wrap:anywhere]">{value}</dd>
              </div>
            ))}
        </dl>
      ) : (
        <p className="p-[22px] text-mute">
          {admin
            ? '아직 입금 계좌가 없습니다. 관리 화면의 ‘회비 안내’ 탭에서 입력해 주세요.'
            : '운영진이 입금 계좌를 곧 안내할 예정입니다.'}
        </p>
      )}
    </div>
  );
}

function SideCard({ tone, children }: { tone?: 'ok' | 'no'; children: ReactNode }) {
  return <Card className={cx('rounded-xl p-[22px]', tone === 'ok' && 'border-ok')}>{children}</Card>;
}

function DuesBody({ admin }: { admin: boolean }) {
  const { refresh } = useSession();
  const [dues, setDues] = useState<DuesViewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getDues(controller.signal).then(
      (result) => {
        setDues(result);
        setError(null);
      },
      (cause: unknown) => {
        if (isAbort(cause) || controller.signal.aborted) return;
        if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
        setError(failureOf(cause).message);
      },
    );
    return () => controller.abort();
  }, [attempt, refresh]);

  if (!dues) {
    return error ? (
      <div>
        <FormError>{error}</FormError>
        <FormActions>
          <Button onClick={() => setAttempt((n) => n + 1)}>다시 불러오기</Button>
        </FormActions>
      </div>
    ) : (
      <EmptyState>불러오는 중…</EmptyState>
    );
  }

  const label = yearMonthLabel(dues.month);
  const { rate } = dues;
  return (
    <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-start gap-[clamp(20px,4vw,40px)] max-[860px]:grid-cols-[minmax(0,1fr)]">
      <Bill dues={dues} admin={admin} />
      <div className="flex flex-col gap-4">
        <SideCard tone={dues.mine.paid ? 'ok' : 'no'}>
          {dues.mine.paid ? (
            <>
              <b className="mb-1.5 block text-[22px] text-ok">{label} 회비 납부 완료</b>
              <span className="text-mute">총무가 입금을 확인했습니다. 감사합니다.</span>
            </>
          ) : (
            <>
              <b className="mb-1.5 block text-[22px] text-brick">{label} 회비 미납</b>
              <span className="text-mute">
                입금 후 총무가 확인하면 ‘납부 완료’로 바뀝니다. 입금자명을 규칙대로 적어 주세요.
              </span>
            </>
          )}
        </SideCard>
        <SideCard>
          <b className="mb-1.5 block text-[17px] text-ink">
            {label} 납부율 {rate.percent}%
          </b>
          <div
            role="progressbar"
            aria-label={`${label} 납부율`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={rate.percent}
            className="mt-2.5 mb-1.5 h-3 overflow-hidden rounded-full bg-soft"
          >
            <i className="block h-full bg-brick" style={{ width: `${rate.percent}%` }} />
          </div>
          <span className="text-mute">
            승인된 동문 {rate.memberCount}명 중 {rate.paidCount}명 납부
          </span>
        </SideCard>
      </div>
    </div>
  );
}

export function DuesView() {
  const { me } = useSession();
  return (
    <Page>
      <PageHeader
        title="회비"
        description="월회비를 본회 전용 계좌로 받습니다(정관 제16조·제17조). 승인된 동문에게만 보이는 화면입니다."
      />
      <AccessGate area="dues">
        <DuesBody admin={isAdmin(me)} />
      </AccessGate>
    </Page>
  );
}
