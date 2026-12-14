import type { NewsItem, NewsKind } from '@gmep-hej/contracts';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ApiError } from '../../api/client';
import { listNews } from '../../api/news-coup';
import { Button } from '../../components/button';
import { Card } from '../../components/card';
import { EmptyState } from '../../components/empty-state';
import { FormActions, FormError, Toolbar, ToolbarInput } from '../../components/field';
import { Page, PageHeader } from '../../components/layout';
import { PressedGroup } from '../../components/pressed-group';
import { failureOf, isAbort } from '../../forms/validation';
import { isMemberRole, useSession } from '../../session/session';
import { AccessGate } from '../../shell/access-gate';
import { NewsFormDialog } from './news-form-dialog';
import { newsKindText } from './news-labels';
import { NewsRow } from './news-row';

type KindFilter = 'all' | NewsKind;

function kindFromQuery(value: string | null): KindFilter {
  return value === 'press' || value === 'investment' ? value : 'all';
}

/** 시안 renderPress의 검색: 제목, 매체·투자사, 관련 동문, 요약, 금액 */
function matches(item: NewsItem, query: string): boolean {
  if (query === '') return true;
  const haystack = [item.title, item.source, item.relatedMembers, item.summary, item.amount].filter(Boolean).join(' ');
  return haystack.toLowerCase().includes(query);
}

type Editing = { item: NewsItem | null } | null;

export function NewsView() {
  const { me } = useSession();
  const [editing, setEditing] = useState<Editing>(null);
  const [reload, setReload] = useState(0);
  const [searchParams] = useSearchParams();
  const [kind, setKind] = useState<KindFilter>(() => kindFromQuery(searchParams.get('kind')));

  return (
    <Page>
      <PageHeader
        title="동문 소식"
        description="동문의 언론보도와 투자유치 소식을 기록합니다. 동문끼리 함께 낸 성과는 Co-up에 올려 주세요."
        actions={
          isMemberRole(me) ? (
            <Button variant="primary" onClick={() => setEditing({ item: null })}>
              소식 추가
            </Button>
          ) : null
        }
      />
      <AccessGate area="news">
        <NewsList kind={kind} onKindChange={setKind} reload={reload} onEdit={(item) => setEditing({ item })} />
        <NewsFormDialog
          open={editing !== null}
          item={editing?.item ?? null}
          defaultKind={kind === 'all' ? 'press' : kind}
          onClose={() => setEditing(null)}
          onChanged={() => setReload((n) => n + 1)}
        />
      </AccessGate>
    </Page>
  );
}

type NewsListProps = {
  kind: KindFilter;
  onKindChange: (kind: KindFilter) => void;
  reload: number;
  onEdit: (item: NewsItem) => void;
};

function NewsList({ kind, onKindChange, reload, onEdit }: NewsListProps) {
  const { refresh } = useSession();
  const [items, setItems] = useState<NewsItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    listNews(controller.signal).then(
      (list) => {
        setItems(list);
        setError(null);
      },
      (cause: unknown) => {
        if (isAbort(cause) || controller.signal.aborted) return;
        // 세션이 끝났거나 승인이 취소되었으면 로그인 상태를 다시 조회해 접근 안내로 바꾼다.
        if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
        setError(failureOf(cause).message);
      },
    );
    return () => controller.abort();
  }, [attempt, reload, refresh]);

  const normalized = query.trim().toLowerCase();
  const shown = useMemo(
    () => (items ?? []).filter((item) => (kind === 'all' || item.kind === kind) && matches(item, normalized)),
    [items, kind, normalized],
  );

  if (items === null) {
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

  const count = (k: NewsKind) => items.filter((item) => item.kind === k).length;
  const options = [
    { value: 'all' as const, label: `전체 ${items.length}` },
    { value: 'press' as const, label: `${newsKindText.press.label} ${count('press')}` },
    { value: 'investment' as const, label: `${newsKindText.investment.label} ${count('investment')}` },
  ];

  return (
    <>
      <PressedGroup label="소식 종류" options={options} value={kind} onChange={onKindChange} />
      <Toolbar>
        <ToolbarInput
          type="search"
          aria-label="소식 검색"
          placeholder="제목, 매체·투자사, 동문 이름 검색"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </Toolbar>
      <Card border="ink" className="overflow-hidden">
        {shown.length === 0 ? (
          <EmptyState className="px-5 py-7">
            {items.length === 0
              ? '아직 등록된 소식이 없습니다. 언론보도나 투자유치 소식을 처음으로 추가해 주세요.'
              : '해당하는 소식이 없습니다.'}
          </EmptyState>
        ) : (
          <ul>
            {shown.map((item) => (
              <NewsRow key={item.id} item={item} onEdit={item.canEdit ? () => onEdit(item) : undefined} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
