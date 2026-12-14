import { describe, expect, it } from 'vitest';
import { createUnhidePost } from '../../../../src/application/usecases/admin/unhide-post';
import { NotFound } from '../../../../src/domain/errors';
import { includingHiddenPosts } from '../../../../src/domain/post';
import { recordCalls } from '../../../support/call-recorder';
import { admin, at, seededPosts } from './admin-posts-fixture';

describe('게시물 숨김 해제', () => {
  it('숨긴 활동사진의 숨김 시각을 지운다', async () => {
    const seeded = await seededPosts();
    const photo = (await seeded.photos.findById('photo-1', includingHiddenPosts))!;
    await seeded.photos.save({ ...photo, hiddenAt: at(10) });
    const { deps, calls } = recordCalls(seeded);

    expect(await createUnhidePost(deps).execute(admin, { kind: 'photo', postId: 'photo-1' })).toEqual({
      kind: 'photo',
      postId: 'photo-1',
      hiddenAt: null,
    });
    expect(calls).toEqual(['photos.findById', 'photos.save']);
    expect((await deps.photos.findById('photo-1', includingHiddenPosts))?.hiddenAt).toBeNull();
  });

  it('숨기지 않은 게시물도 성공한다', async () => {
    const deps = await seededPosts();
    const result = await createUnhidePost(deps).execute(admin, { kind: 'coup', postId: 'coup-2' });
    expect(result.hiddenAt).toBeNull();
  });

  it('없는 게시물은 NotFound', async () => {
    const deps = await seededPosts();
    await expect(createUnhidePost(deps).execute(admin, { kind: 'coup', postId: 'coup-x' })).rejects.toBeInstanceOf(
      NotFound,
    );
  });
});
