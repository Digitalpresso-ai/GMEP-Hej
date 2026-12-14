import type { BylawsResponse } from '@gmep-hej/contracts';
import { useEffect, useState } from 'react';
import { getBylaws } from '../../api/bylaws-dues';
import { ApiError } from '../../api/client';
import { Button } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { FormActions, FormError, Toolbar, ToolbarInput } from '../../components/field';
import { Page, PageHeader } from '../../components/layout';
import { failureOf, isAbort } from '../../forms/validation';
import { isAdmin, useSession } from '../../session/session';
import { AccessGate } from '../../shell/access-gate';
import { BylawsDocument } from './bylaws-document';
import { ReviseBylawsDialog } from './revise-bylaws-dialog';

/** loading: 불러오는 중, empty: 게시된 판이 없음(404) */
type Loaded = { state: 'loading' } | { state: 'empty' } | { state: 'error'; message: string } | { state: 'ready'; bylaws: BylawsResponse };

function BylawsBody({ admin, editing, onEditDone }: { admin: boolean; editing: boolean; onEditDone: () => void }) {
  const { refresh } = useSession();
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getBylaws(controller.signal).then(
      (bylaws) => setLoaded({ state: 'ready', bylaws }),
      (cause: unknown) => {
        if (isAbort(cause) || controller.signal.aborted) return;
        if (cause instanceof ApiError && cause.code === 'not_found') {
          setLoaded({ state: 'empty' });
          return;
        }
        if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
        setLoaded({ state: 'error', message: failureOf(cause).message ?? '' });
      },
    );
    return () => controller.abort();
  }, [attempt, refresh]);

  const current = loaded.state === 'ready' ? loaded.bylaws : null;

  return (
    <>
      <Toolbar>
        <ToolbarInput
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="조항 검색 (예: 회비, 임원, 총회)"
          aria-label="정관 검색"
        />
      </Toolbar>
      {loaded.state === 'loading' ? <EmptyState>정관을 불러오는 중…</EmptyState> : null}
      {loaded.state === 'empty' ? (
        <EmptyState>
          {admin
            ? '아직 정관이 입력되지 않았습니다. 오른쪽 위 ‘정관 입력·개정’에서 전문을 붙여넣어 주세요.'
            : '아직 정관이 게시되지 않았습니다. 동문회 운영진이 곧 올릴 예정입니다.'}
        </EmptyState>
      ) : null}
      {loaded.state === 'error' ? (
        <div>
          <FormError>{loaded.message}</FormError>
          <FormActions>
            <Button onClick={() => setAttempt((n) => n + 1)}>다시 불러오기</Button>
          </FormActions>
        </div>
      ) : null}
      {current ? <BylawsDocument bylaws={current} query={query} /> : null}
      {admin ? (
        <ReviseBylawsDialog
          open={editing && loaded.state !== 'loading'}
          current={current}
          onClose={onEditDone}
          onSaved={(bylaws) => {
            setLoaded({ state: 'ready', bylaws });
            onEditDone();
          }}
        />
      ) : null}
    </>
  );
}

export function BylawsView() {
  const { me } = useSession();
  const [editing, setEditing] = useState(false);
  const admin = isAdmin(me);
  return (
    <Page>
      <PageHeader
        title="동문회 정관"
        description="조항별로 읽고, 검색어로 필요한 조항을 바로 찾을 수 있습니다."
        actions={admin ? <Button onClick={() => setEditing(true)}>정관 입력·개정</Button> : null}
      />
      <AccessGate area="bylaws">
        <BylawsBody admin={admin} editing={editing} onEditDone={() => setEditing(false)} />
      </AccessGate>
    </Page>
  );
}
