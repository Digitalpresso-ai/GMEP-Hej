import {
  adminPostListResponseSchema,
  adminPostVisibilityResponseSchema,
  errorBodySchema,
  newsListResponseSchema,
} from '@gmep-hej/contracts';
import { includingHiddenPosts } from '@gmep-hej/core';
import { makeActivityPhoto, makeCoupAchievement, makeNewsPost } from '@gmep-hej/core/test-support';
import { describe, expect, it, vi } from 'vitest';
import type { HttpMethod } from '../../src/routes/registrar';
import { createTestApi, roleMembers } from '../support';

const at = (day: number) => new Date(`2026-03-${String(day).padStart(2, '0')}T00:00:00.000Z`);

async function seeded() {
  const t = createTestApi();
  const authorId = roleMembers.approved.id;
  await t.deps.news.save(makeNewsPost(1, { authorId, createdAt: at(1) }));
  await t.deps.coups.save(makeCoupAchievement(2, { authorId, partnerMemberIds: [authorId], createdAt: at(2) }));
  await t.deps.photos.save(makeActivityPhoto(3, { authorId: null, createdAt: at(3) }));
  t.deps.clock.set(at(20));
  return t;
}

const routes: readonly [HttpMethod, string][] = [
  ['GET', '/api/admin/posts'],
  ['POST', '/api/admin/posts/news/news-1/hide'],
  ['POST', '/api/admin/posts/news/news-1/unhide'],
  ['DELETE', '/api/admin/posts/news/news-1'],
];

describe('게시물 관리 라우트 공통', () => {
  it.each(routes)('%s %s: 비로그인 401, 승인 대기·승인 동문 403이고 게시물을 바꾸지 않는다', async (method, path) => {
    for (const [role, status] of [
      ['anon', 401],
      ['pending', 403],
      ['approved', 403],
    ] as const) {
      const t = await seeded();
      const res = await t.request(role, method, path);
      expect(res.status, role).toBe(status);
      expect(Object.keys(errorBodySchema.parse(await res.json())).sort()).toEqual(['code', 'message']);
      expect(await t.deps.news.findById('news-1', includingHiddenPosts)).toMatchObject({ hiddenAt: null });
    }
  });
});

describe('GET /api/admin/posts', () => {
  it('숨김을 포함해 늦게 등록한 순으로 돌려주고, 탈퇴한 작성자는 null이며 저장소 경로는 넣지 않는다', async () => {
    const t = await seeded();
    await t.request('admin', 'POST', '/api/admin/posts/news/news-1/hide');

    const res = await t.request('admin', 'GET', '/api/admin/posts');
    const raw = (await res.json()) as Record<string, unknown>[];

    expect(res.status).toBe(200);
    expect(adminPostListResponseSchema.parse(raw)).toEqual([
      {
        kind: 'photo',
        id: 'photo-3',
        typeLabel: '활동사진',
        title: makeActivityPhoto(3).eventName,
        authorName: null,
        createdAt: at(3).toISOString(),
        hiddenAt: null,
      },
      {
        kind: 'coup',
        id: 'coup-2',
        typeLabel: '함께 해낸 성과',
        title: makeCoupAchievement(2).title,
        authorName: roleMembers.approved.name,
        createdAt: at(2).toISOString(),
        hiddenAt: null,
      },
      {
        kind: 'news',
        id: 'news-1',
        typeLabel: '언론보도',
        title: makeNewsPost(1).title,
        authorName: roleMembers.approved.name,
        createdAt: at(1).toISOString(),
        hiddenAt: at(20).toISOString(),
      },
    ]);
    expect(JSON.stringify(raw)).not.toContain('activity-photos/');
    expect(JSON.stringify(raw)).not.toContain('coup-photos/');
  });
});

describe('POST /api/admin/posts/:kind/:postId/hide·unhide', () => {
  it('숨기면 승인 동문의 소식 목록에서 빠지고, 해제하면 다시 나온다', async () => {
    const t = await seeded();

    const hidden = await t.request('admin', 'POST', '/api/admin/posts/news/news-1/hide');
    expect(hidden.status).toBe(200);
    expect(adminPostVisibilityResponseSchema.parse(await hidden.json())).toEqual({
      kind: 'news',
      postId: 'news-1',
      hiddenAt: at(20).toISOString(),
    });
    const listed = await t.request('approved', 'GET', '/api/news');
    expect(newsListResponseSchema.parse(await listed.json())).toEqual([]);

    const shown = await t.request('admin', 'POST', '/api/admin/posts/news/news-1/unhide');
    expect(await shown.json()).toEqual({ kind: 'news', postId: 'news-1', hiddenAt: null });
    const relisted = await t.request('approved', 'GET', '/api/news');
    expect(newsListResponseSchema.parse(await relisted.json()).map((post) => post.id)).toEqual(['news-1']);
  });

  it('숨긴 게시물은 승인 동문 홈 요약의 숫자에서 빠진다', async () => {
    const t = await seeded();
    await t.request('admin', 'POST', '/api/admin/posts/coup/coup-2/hide');
    const res = await t.request('approved', 'GET', '/api/home');
    expect(((await res.json()) as { counts: { coup: number } }).counts.coup).toBe(0);
  });

  it('없는 게시물은 404, 목록에 없는 종류는 422', async () => {
    const t = await seeded();
    const missing = await t.request('admin', 'POST', '/api/admin/posts/photo/news-1/hide');
    expect(missing.status).toBe(404);
    expect(errorBodySchema.parse(await missing.json()).message).toBe('게시물을 찾을 수 없습니다.');

    const wrongKind = await t.request('admin', 'POST', '/api/admin/posts/bylaws/news-1/hide');
    expect(wrongKind.status).toBe(422);
    expect(errorBodySchema.parse(await wrongKind.json()).fields).toEqual({ kind: '게시물 종류를 확인해 주세요.' });
  });
});

describe('DELETE /api/admin/posts/:kind/:postId', () => {
  it('활동사진을 지우면 204이고 원본·작은 사진 파일을 지운다', async () => {
    const t = await seeded();
    const res = await t.request('admin', 'DELETE', '/api/admin/posts/photo/photo-3');
    expect(res.status).toBe(204);
    expect(await t.deps.photos.findById('photo-3', includingHiddenPosts)).toBeNull();
    expect(t.deps.storage.deleted).toEqual([makeActivityPhoto(3).path, makeActivityPhoto(3).thumbnailPath]);
  });

  it('성과 사진 파일 삭제가 실패해도 204이고 글은 지워진다', async () => {
    const t = await seeded();
    vi.spyOn(t.deps.storage, 'delete').mockRejectedValueOnce(new Error('저장소 실패'));
    const res = await t.request('admin', 'DELETE', '/api/admin/posts/coup/coup-2');
    expect(res.status).toBe(204);
    expect(await t.deps.coups.findById('coup-2', includingHiddenPosts)).toBeNull();
  });

  it('Origin이 다르면 지우지 않는다', async () => {
    const t = await seeded();
    const res = await t.request('admin', 'DELETE', '/api/admin/posts/news/news-1', { origin: 'https://evil.example.test' });
    expect(res.status).toBe(403);
    expect(await t.deps.news.findById('news-1', includingHiddenPosts)).not.toBeNull();
  });
});
