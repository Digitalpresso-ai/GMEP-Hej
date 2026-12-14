import { describe, expect, it, vi } from 'vitest';
import { createDeletePost } from '../../../../src/application/usecases/admin/delete-post';
import { createHidePost } from '../../../../src/application/usecases/admin/hide-post';
import { NotFound } from '../../../../src/domain/errors';
import { includingHiddenPosts } from '../../../../src/domain/post';
import { recordCalls } from '../../../support/call-recorder';
import { makeCoupAchievement } from '../../../support/news-coup';
import { makeActivityPhoto } from '../../../support/photos';
import { admin, seededPosts } from './admin-posts-fixture';

describe('게시물 삭제', () => {
  it('소식은 행만 지우고 저장소를 호출하지 않는다', async () => {
    const { deps, calls } = recordCalls(await seededPosts());
    await createDeletePost(deps).execute(admin, { kind: 'news', postId: 'news-1' });
    expect(calls).toEqual(['news.findById', 'news.delete']);
    expect(await deps.news.findById('news-1', includingHiddenPosts)).toBeNull();
  });

  it('사진이 없는 Co-up 기회는 행만 지운다', async () => {
    const { deps, calls } = recordCalls(await seededPosts());
    await createDeletePost(deps).execute(admin, { kind: 'coup', postId: 'coup-1' });
    expect(calls).toEqual(['coups.findById', 'coups.delete']);
  });

  it('Co-up 성과는 행을 먼저 지우고 성과 사진 파일을 지운다', async () => {
    const { deps, calls } = recordCalls(await seededPosts());
    await createDeletePost(deps).execute(admin, { kind: 'coup', postId: 'coup-2' });
    expect(calls).toEqual(['coups.findById', 'coups.delete', 'storage.delete']);
    expect(deps.storage.deleted).toEqual([makeCoupAchievement(2).photoPath]);
    expect(await deps.coups.findById('coup-2', includingHiddenPosts)).toBeNull();
  });

  it('활동사진은 행을 먼저 지우고 원본·작은 사진 파일을 지운다', async () => {
    const { deps, calls } = recordCalls(await seededPosts());
    await createDeletePost(deps).execute(admin, { kind: 'photo', postId: 'photo-1' });
    expect(calls).toEqual(['photos.findById', 'photos.delete', 'storage.delete']);
    expect(deps.storage.deleted).toEqual([makeActivityPhoto(1).path, makeActivityPhoto(1).thumbnailPath]);
  });

  it('숨긴 게시물도 지운다', async () => {
    const deps = await seededPosts();
    await createHidePost(deps).execute(admin, { kind: 'photo', postId: 'photo-1' });
    await createDeletePost(deps).execute(admin, { kind: 'photo', postId: 'photo-1' });
    expect(await deps.photos.findById('photo-1', includingHiddenPosts)).toBeNull();
  });

  it('DB 행 삭제가 실패하면 파일을 지우지 않는다', async () => {
    const deps = await seededPosts();
    vi.spyOn(deps.photos, 'delete').mockRejectedValueOnce(new Error('삭제 실패'));
    await expect(createDeletePost(deps).execute(admin, { kind: 'photo', postId: 'photo-1' })).rejects.toThrow('삭제 실패');
    expect(deps.storage.deleted).toEqual([]);
  });

  it('행을 지운 뒤 파일 삭제가 실패해도 삭제는 성공한다', async () => {
    const deps = await seededPosts();
    vi.spyOn(deps.storage, 'delete').mockRejectedValueOnce(new Error('저장소 실패'));
    await expect(createDeletePost(deps).execute(admin, { kind: 'coup', postId: 'coup-2' })).resolves.toBeUndefined();
    expect(await deps.coups.findById('coup-2', includingHiddenPosts)).toBeNull();
  });

  it('없는 게시물은 NotFound이고 아무것도 지우지 않는다', async () => {
    const { deps, calls } = recordCalls(await seededPosts());
    await expect(createDeletePost(deps).execute(admin, { kind: 'news', postId: 'coup-1' })).rejects.toBeInstanceOf(
      NotFound,
    );
    expect(calls).toEqual(['news.findById']);
  });
});
