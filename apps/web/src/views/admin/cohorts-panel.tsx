import type { AdminCohort } from '@gmep-hej/contracts';
import { useState } from 'react';
import { addCohort, deleteCohort, listAdminCohorts, renameCohort, reorderCohorts } from '../../api/bylaws-dues';
import { ApiError } from '../../api/client';
import { Button, IconButton } from '../../components/button';
import { ConfirmDialog, Dialog } from '../../components/dialog';
import { FormActions, TextField, Toolbar, ToolbarInput } from '../../components/field';
import { SectionHeader } from '../../components/layout';
import { useToast } from '../../components/toast';
import { failureOf } from '../../forms/validation';
import { useSession } from '../../session/session';
import { useAdminLoad } from './admin-load';
import { LoadState } from './admin-load-state';

const sameLabel = (a: string, b: string) =>
  a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/** 시안 관리 화면 '기수 목록': 가입 화면의 기수 선택지를 추가·이름 변경·순서 변경·삭제한다. */
export function CohortsPanel() {
  const toast = useToast();
  const { refresh } = useSession();
  const { data, error, reload, setData } = useAdminLoad(listAdminCohorts, []);
  const [newLabel, setNewLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<AdminCohort | null>(null);
  const [renaming, setRenaming] = useState<{ cohort: AdminCohort; label: string; error?: string | undefined } | null>(null);

  async function run(work: () => Promise<void>, done: string): Promise<boolean> {
    setBusy(true);
    try {
      await work();
      toast(done);
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
      const failure = failureOf(cause);
      // 다른 관리자가 먼저 바꿨을 수 있으므로 목록을 다시 불러온다.
      if (cause instanceof ApiError && cause.code === 'conflict') reload();
      toast(failure.message ?? Object.values(failure.fields)[0] ?? '처리하지 못했습니다');
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <section aria-label="기수 목록 관리">
        <SectionHeader title="기수 목록" />
        <LoadState error={error} onRetry={reload} />
      </section>
    );
  }

  const cohorts = data;

  function add() {
    const label = newLabel.trim();
    if (!label) return;
    if (cohorts.some((cohort) => sameLabel(cohort.label, label))) {
      toast('이미 있는 기수입니다');
      return;
    }
    void run(async () => {
      const added = await addCohort(label);
      setData((prev) => (prev ? [...prev, added] : [added]));
      setNewLabel('');
    }, '기수 목록을 저장했습니다');
  }

  function moveUp(index: number) {
    if (index < 1) return;
    const ids = cohorts.map((cohort) => cohort.id);
    [ids[index - 1], ids[index]] = [ids[index]!, ids[index - 1]!];
    void run(async () => {
      const reordered = await reorderCohorts(ids);
      setData(() => reordered);
    }, '기수 목록을 저장했습니다');
  }

  return (
    <section aria-label="기수 목록 관리">
      <SectionHeader title="기수 목록" />
      <p className="mt-3 text-[14px] text-mute">회원가입 화면의 기수 선택지입니다. 새 기수가 생기면 여기에 추가하세요.</p>
      <ul aria-label="기수">
        {cohorts.map((cohort, index) => (
          <li key={cohort.id} className="flex flex-wrap items-center gap-3 border-b border-line py-2">
            <div className="flex-[1_1_180px]">
              <b className="block">{cohort.label}</b>
              <small className="text-[14px] text-mute">
                동문 {cohort.approvedCount}명
                {cohort.memberCount > cohort.approvedCount ? ` · 신청 ${cohort.memberCount - cohort.approvedCount}명` : ''}
              </small>
            </div>
            <div className="flex gap-1.5">
              <IconButton aria-label={`${cohort.label} 위로`} disabled={busy || index === 0} onClick={() => moveUp(index)}>
                ↑
              </IconButton>
              <IconButton
                aria-label={`${cohort.label} 이름 변경`}
                disabled={busy}
                onClick={() => setRenaming({ cohort, label: cohort.label })}
              >
                이름 변경
              </IconButton>
              <IconButton aria-label={`${cohort.label} 삭제`} disabled={busy} onClick={() => setRemoving(cohort)}>
                삭제
              </IconButton>
            </div>
          </li>
        ))}
      </ul>
      <Toolbar className="mt-2.5">
        <ToolbarInput
          value={newLabel}
          onChange={(event) => setNewLabel(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') add();
          }}
          placeholder="예: Hej 3기 (2028)"
          maxLength={30}
          aria-label="새 기수"
        />
        <Button disabled={busy} onClick={add}>
          추가
        </Button>
      </Toolbar>
      <ConfirmDialog
        open={removing !== null}
        title="기수를 목록에서 뺄까요?"
        message={removing ? `${removing.label} 선택지를 없앱니다. 이 기수로 가입한 회원이 있으면 삭제할 수 없습니다.` : undefined}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const target = removing;
          if (!target || busy) return;
          setRemoving(null);
          void run(async () => {
            await deleteCohort(target.id);
            setData((prev) => prev && prev.filter((cohort) => cohort.id !== target.id));
          }, '기수 목록을 저장했습니다');
        }}
      />
      <Dialog open={renaming !== null} onClose={() => setRenaming(null)} title="기수 이름 변경">
        {renaming ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const target = renaming;
              const label = target.label.trim();
              if (!label) {
                setRenaming({ ...target, error: '기수 이름을 입력해 주세요.' });
                return;
              }
              void run(async () => {
                const renamed = await renameCohort(target.cohort.id, label);
                setData((prev) => prev && prev.map((cohort) => (cohort.id === renamed.id ? renamed : cohort)));
                setRenaming(null);
              }, '기수 목록을 저장했습니다');
            }}
          >
            <TextField
              label="기수 이름"
              required
              maxLength={30}
              value={renaming.label}
              error={renaming.error}
              onChange={(event) => setRenaming({ ...renaming, label: event.target.value, error: undefined })}
            />
            <FormActions>
              <Button onClick={() => setRenaming(null)}>취소</Button>
              <Button type="submit" variant="primary" disabled={busy}>
                저장
              </Button>
            </FormActions>
          </form>
        ) : null}
      </Dialog>
    </section>
  );
}
