import type { ApplicationItem, MemberStatus } from '@gmep-hej/contracts';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  approveMember,
  grantAdmin,
  listApplications,
  rejectMember,
  revokeAdmin,
  revokeApproval,
} from '../../api/admin';
import { ApiError } from '../../api/client';
import { Button } from '../../components/button';
import { Card } from '../../components/card';
import { ConfirmDialog } from '../../components/dialog';
import { EmptyState } from '../../components/empty-state';
import { FormActions, FormError } from '../../components/field';
import { PressedGroup } from '../../components/pressed-group';
import { Tag } from '../../components/tag';
import { useToast } from '../../components/toast';
import { failureOf, isAbort } from '../../forms/validation';
import { useSession } from '../../session/session';
import { usePendingCount } from '../../shell/pending-count';

/** 관리 목록의 한 줄. 세 탭(승인 대기·반려·승인 동문) 모두 관리자용 신청 목록에서 가져온다. */
export type AdminRow = ApplicationItem;

export type AdminAction = 'approve' | 'reject' | 'revokeApproval' | 'grantAdmin' | 'revokeAdmin';

const statusLabel: Record<MemberStatus, string> = { pending: '승인 대기', rejected: '반려', approved: '승인 동문' };

/** 확인 대화상자 문구. 승인은 되돌릴 수 있고 메일만 나가므로 확인 없이 바로 처리한다. */
const confirmCopy: Record<Exclude<AdminAction, 'approve'>, { title: (name: string) => string; message: string; label: string }> = {
  reject: {
    title: (name) => `${name}님의 가입 신청을 반려할까요?`,
    message: '반려하면 동문 명부와 연락처를 볼 수 없습니다. 나중에 다시 승인할 수 있습니다.',
    label: '반려',
  },
  revokeApproval: {
    title: (name) => `${name}님의 승인을 취소할까요?`,
    message: '승인 대기로 돌아가 동문 명부와 연락처를 더 볼 수 없게 됩니다.',
    label: '승인 취소',
  },
  grantAdmin: {
    title: (name) => `${name}님을 관리자로 지정할까요?`,
    message: '관리자는 가입 승인·반려와 동문 관리, 관리자 지정을 할 수 있습니다.',
    label: '지정',
  },
  revokeAdmin: {
    title: (name) => `${name}님의 관리자 권한을 해제할까요?`,
    message: '관리 화면을 더 볼 수 없게 됩니다. 승인 동문 자격은 유지됩니다.',
    label: '해제',
  },
};

const dateFormat = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeZone: 'Asia/Seoul' });

function formatDate(iso: string): string | null {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : dateFormat.format(date);
}

type Loaded = { rows: AdminRow[] };

async function run(action: AdminAction, row: AdminRow): Promise<{ message: string; isAdmin?: boolean }> {
  switch (action) {
    case 'approve': {
      const result = await approveMember(row.id);
      return {
        message: result.mailSent
          ? `${row.name}님을 승인했습니다`
          : `${row.name}님을 승인했습니다. 승인 메일은 보내지 못했으니 직접 알려 주세요`,
      };
    }
    case 'reject':
      await rejectMember(row.id);
      return { message: `${row.name}님의 신청을 반려했습니다` };
    case 'revokeApproval':
      await revokeApproval(row.id);
      return { message: `${row.name}님의 승인을 취소했습니다` };
    case 'grantAdmin': {
      const result = await grantAdmin(row.id);
      return { message: `${row.name}님을 관리자로 지정했습니다`, isAdmin: result.isAdmin };
    }
    case 'revokeAdmin': {
      const result = await revokeAdmin(row.id);
      return { message: `${row.name}님의 관리자 권한을 해제했습니다`, isAdmin: result.isAdmin };
    }
  }
}

/** 관리 화면 본문: 상태별 신청·동문 목록과 승인·반려·승인 취소·관리자 지정·해제. */
export function AdminPanel() {
  const { me, refresh: refreshSession } = useSession();
  const pending = usePendingCount();
  const toast = useToast();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<MemberStatus>('pending');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<{ action: Exclude<AdminAction, 'approve'>; row: AdminRow } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    listApplications(controller.signal).then(
      (rows) => {
        setLoaded({ rows });
        setError(null);
      },
      (cause: unknown) => {
        if (isAbort(cause) || controller.signal.aborted) return;
        if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) {
          void refreshSession();
        }
        setError(failureOf(cause).message);
      },
    );
    return () => controller.abort();
  }, [attempt, refreshSession]);

  const counts = useMemo(() => {
    const result: Record<MemberStatus, number> = { pending: 0, rejected: 0, approved: 0 };
    for (const row of loaded?.rows ?? []) result[row.status] += 1;
    return result;
  }, [loaded]);

  const perform = useCallback(
    async (action: AdminAction, row: AdminRow) => {
      setBusy(true);
      try {
        const result = await run(action, row);
        const { isAdmin } = result;
        // 다시 불러오기 전에도 버튼이 지정·해제 결과에 맞게 바뀌도록 응답의 관리자 여부를 바로 반영한다.
        if (isAdmin !== undefined) {
          setLoaded((prev) => prev && { rows: prev.rows.map((r) => (r.id === row.id ? { ...r, isAdmin } : r)) });
        }
        toast(result.message);
      } catch (cause) {
        if (cause instanceof ApiError && cause.code === 'unauthenticated') void refreshSession();
        // 이미 관리자인 회원을 지정하는 등 상태가 맞지 않으면 서버 문구(예: '이미 관리자입니다.')를 그대로 보여 준다.
        toast(failureOf(cause).message ?? '처리하지 못했습니다');
      } finally {
        setBusy(false);
        setAttempt((n) => n + 1);
        pending.refresh();
      }
    },
    [pending, refreshSession, toast],
  );

  if (!loaded) {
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

  const rows = loaded.rows.filter((row) => row.status === filter);

  return (
    <>
      <PressedGroup
        label="신청 상태"
        options={(['pending', 'rejected', 'approved'] as const).map((status) => ({
          value: status,
          label: `${statusLabel[status]} ${counts[status]}`,
        }))}
        value={filter}
        onChange={setFilter}
      />
      {error ? <FormError>{error}</FormError> : null}
      {rows.length === 0 ? (
        <EmptyState>{emptyCopy[filter]}</EmptyState>
      ) : (
        <ul className="flex flex-col gap-2.5" aria-label={`${statusLabel[filter]} 목록`}>
          {rows.map((row) => (
            <li key={row.id}>
              <AdminRowCard
                row={row}
                isSelf={row.id === me.memberId}
                busy={busy}
                onAction={(action) => {
                  if (action === 'approve') void perform(action, row);
                  else setConfirm({ action, row });
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={confirm !== null}
        title={confirm ? confirmCopy[confirm.action].title(confirm.row.name) : ''}
        message={confirm ? confirmCopy[confirm.action].message : undefined}
        confirmLabel={confirm ? confirmCopy[confirm.action].label : undefined}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (!confirm || busy) return;
          setConfirm(null);
          void perform(confirm.action, confirm.row);
        }}
      />
    </>
  );
}

const emptyCopy: Record<MemberStatus, string> = {
  pending: '승인을 기다리는 신청이 없습니다.',
  rejected: '반려한 신청이 없습니다.',
  approved: '아직 승인된 동문이 없습니다.',
};

type AdminRowCardProps = {
  row: AdminRow;
  isSelf: boolean;
  busy: boolean;
  onAction: (action: AdminAction) => void;
};

function AdminRowCard({ row, isSelf, busy, onAction }: AdminRowCardProps) {
  const work = [row.company, row.title].filter(Boolean).join(' · ');
  const applied = formatDate(row.createdAt);
  const button = (action: AdminAction, label: string, variant?: 'primary' | 'danger') => (
    <Button size="sm" variant={variant} disabled={busy} onClick={() => onAction(action)} aria-label={`${row.name} ${label}`}>
      {label}
    </Button>
  );
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
      <div className="min-w-0">
        <b className="text-[17px]">{row.name}</b>
        {isSelf ? <span className="ml-1.5 text-[14px] text-mute">(나)</span> : null}
        <div>
          <Tag tone="strong">{row.cohortLabel}</Tag>
          {row.isAdmin ? <Tag>관리자</Tag> : null}
        </div>
        {work ? <p className="text-[14px]">{work}</p> : null}
        <p className="text-[14px] text-mute">
          {[row.email, applied ? `${applied} 신청` : null].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {row.status === 'pending' ? (
          <>
            {button('reject', '반려', 'danger')}
            {button('approve', '승인', 'primary')}
          </>
        ) : null}
        {row.status === 'rejected' ? button('approve', '승인', 'primary') : null}
        {/* 관리자는 해제한 뒤에야 승인을 취소할 수 있어, 관리자 행에는 해제만 둔다. */}
        {row.status === 'approved' && !isSelf ? (
          row.isAdmin ? (
            button('revokeAdmin', '관리자 해제')
          ) : (
            <>
              {button('revokeApproval', '승인 취소', 'danger')}
              {button('grantAdmin', '관리자 지정')}
            </>
          )
        ) : null}
      </div>
    </Card>
  );
}
