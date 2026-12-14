import type { AdminPostItem, AdminPostKind } from '@gmep-hej/contracts';
import { useMemo, useState } from 'react';
import { deletePost, hidePost, listAdminPosts, unhidePost } from '../../api/admin';
import { ApiError } from '../../api/client';
import { Button } from '../../components/button';
import { Card } from '../../components/card';
import { ConfirmDialog } from '../../components/dialog';
import { EmptyState } from '../../components/empty-state';
import { PressedGroup } from '../../components/pressed-group';
import { Tag } from '../../components/tag';
import { useToast } from '../../components/toast';
import { failureOf } from '../../forms/validation';
import { useSession } from '../../session/session';
import { useAdminLoad } from './admin-load';
import { LoadState } from './admin-load-state';

type PostFilter = 'all' | AdminPostKind;

const filterLabels: Record<PostFilter, string> = { all: '전체', news: '소식', coup: 'Co-up', photo: '활동사진' };

const filters: readonly PostFilter[] = ['all', 'news', 'coup', 'photo'];

export const withdrawnAuthorLabel = '탈퇴한 동문';

const dateFormat = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeZone: 'Asia/Seoul' });

function formatDate(iso: string): string | null {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : dateFormat.format(date);
}

const rowKey = (post: Pick<AdminPostItem, 'kind' | 'id'>) => `${post.kind}:${post.id}`;

/** 관리 화면 '게시물 관리': 숨김 게시물을 포함한 소식·Co-up·활동사진을 종류별로 보고 숨김·해제·삭제한다. */
export function PostsPanel() {
  const toast = useToast();
  const { refresh } = useSession();
  const [filter, setFilter] = useState<PostFilter>('all');
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [confirm, setConfirm] = useState<AdminPostItem | null>(null);
  const { data, error, reload, setData } = useAdminLoad((signal) => listAdminPosts(signal), []);

  const counts = useMemo(() => {
    const result: Record<PostFilter, number> = { all: 0, news: 0, coup: 0, photo: 0 };
    for (const post of data ?? []) {
      result.all += 1;
      result[post.kind] += 1;
    }
    return result;
  }, [data]);

  async function act(post: AdminPostItem, action: 'hide' | 'unhide' | 'delete') {
    const key = rowKey(post);
    setBusy((prev) => new Set(prev).add(key));
    try {
      if (action === 'delete') {
        await deletePost(post.kind, post.id);
        setData((prev) => prev && prev.filter((row) => rowKey(row) !== key));
        toast(`'${post.title}'을(를) 삭제했습니다`);
      } else {
        const result = action === 'hide' ? await hidePost(post.kind, post.id) : await unhidePost(post.kind, post.id);
        setData((prev) => prev && prev.map((row) => (rowKey(row) === key ? { ...row, hiddenAt: result.hiddenAt } : row)));
        toast(action === 'hide' ? `'${post.title}'을(를) 숨겼습니다` : `'${post.title}'의 숨김을 해제했습니다`);
      }
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
      // 이미 지워진 게시물이면 목록을 다시 불러와 서버와 맞춘다.
      if (cause instanceof ApiError && cause.code === 'not_found') reload();
      toast(failureOf(cause).message ?? '처리하지 못했습니다');
    } finally {
      setBusy((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }

  if (!data) return <LoadState error={error} onRetry={reload} />;

  const rows = filter === 'all' ? data : data.filter((post) => post.kind === filter);

  return (
    <section aria-label="게시물 관리">
      <PressedGroup
        label="게시물 종류"
        options={filters.map((value) => ({ value, label: `${filterLabels[value]} ${counts[value]}` }))}
        value={filter}
        onChange={setFilter}
      />
      <p className="mb-3 text-[14px] text-mute">숨긴 게시물은 동문 화면과 홈 요약에 보이지 않습니다. 삭제하면 되돌릴 수 없습니다.</p>
      {rows.length === 0 ? (
        <EmptyState>{filter === 'all' ? '등록된 게시물이 없습니다.' : `${filterLabels[filter]} 게시물이 없습니다.`}</EmptyState>
      ) : (
        <ul className="flex flex-col gap-2.5" aria-label={`${filterLabels[filter]} 게시물 목록`}>
          {rows.map((post) => {
            const hidden = post.hiddenAt !== null;
            const disabled = busy.has(rowKey(post));
            const created = formatDate(post.createdAt);
            return (
              <li key={rowKey(post)}>
                <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-0">
                    <div>
                      <Tag tone="strong">{post.typeLabel}</Tag>
                      {hidden ? <Tag>숨김</Tag> : null}
                    </div>
                    <b className={hidden ? 'text-[17px] text-mute' : 'text-[17px]'}>{post.title}</b>
                    <p className="text-[14px] text-mute">
                      {[post.authorName ?? withdrawnAuthorLabel, created ? `${created} 등록` : null].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={disabled}
                      onClick={() => void act(post, hidden ? 'unhide' : 'hide')}
                      aria-label={`${post.title} ${hidden ? '숨김 해제' : '숨기기'}`}
                    >
                      {hidden ? '숨김 해제' : '숨기기'}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={disabled}
                      onClick={() => setConfirm(post)}
                      aria-label={`${post.title} 삭제`}
                    >
                      삭제
                    </Button>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={confirm !== null}
        title={confirm ? `'${confirm.title}'을(를) 삭제할까요?` : ''}
        message="삭제하면 되돌릴 수 없습니다. 활동사진과 Co-up 성과 사진 파일도 함께 지웁니다. 잠시 가리려면 숨기기를 쓰세요."
        confirmLabel="삭제"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return;
          const target = confirm;
          setConfirm(null);
          void act(target, 'delete');
        }}
      />
    </section>
  );
}
