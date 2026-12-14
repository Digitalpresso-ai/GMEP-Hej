import { describe, expect, it } from 'vitest';
import { createHidePost } from '../../../../src/application/usecases/admin/hide-post';
import { createUnhidePost } from '../../../../src/application/usecases/admin/unhide-post';
import { createListCoupAchievements } from '../../../../src/application/usecases/news-coup/list-coup-achievements';
import { createListCoupOpportunities } from '../../../../src/application/usecases/news-coup/list-coup-opportunities';
import { createListNews } from '../../../../src/application/usecases/news-coup/list-news';
import { createViewHomeSummary } from '../../../../src/application/usecases/news-coup/view-home-summary';
import { createListPhotoAlbums } from '../../../../src/application/usecases/photos/list-photo-albums';
import { NotFound } from '../../../../src/domain/errors';
import { includingHiddenPosts } from '../../../../src/domain/post';
import { recordCalls } from '../../../support/call-recorder';
import { admin, approved, at, seededPosts } from './admin-posts-fixture';

const targets = [
  ['소식', { kind: 'news', postId: 'news-1' }, 'news'],
  ['Co-up 기회', { kind: 'coup', postId: 'coup-1' }, 'coups'],
  ['Co-up 성과', { kind: 'coup', postId: 'coup-2' }, 'coups'],
  ['활동사진', { kind: 'photo', postId: 'photo-1' }, 'photos'],
] as const;

describe('게시물 숨김', () => {
  it.each(targets)('%s를 숨기면 숨긴 시각을 저장하고 돌려준다', async (_label, target, repo) => {
    const { deps, calls } = recordCalls(await seededPosts());
    expect(await createHidePost(deps).execute(admin, target)).toEqual({ ...target, hiddenAt: at(20) });
    expect(calls).toEqual([`${repo}.findById`, 'clock.now', `${repo}.save`]);
    const saved = await deps[repo].findById(target.postId, includingHiddenPosts);
    expect(saved?.hiddenAt).toEqual(at(20));
  });

  it('이미 숨긴 게시물은 처음 숨긴 시각을 유지한다', async () => {
    const deps = await seededPosts();
    await createHidePost(deps).execute(admin, { kind: 'news', postId: 'news-1' });
    deps.clock.set(at(25));
    const again = await createHidePost(deps).execute(admin, { kind: 'news', postId: 'news-1' });
    expect(again.hiddenAt).toEqual(at(20));
  });

  it('숨긴 게시물은 승인 동문의 소식·Co-up·사진 목록과 홈 요약에서 빠진다', async () => {
    const deps = await seededPosts();
    for (const [, target] of targets) await createHidePost(deps).execute(admin, target);

    expect(await createListNews(deps).execute(approved)).toEqual([]);
    expect(await createListCoupOpportunities(deps).execute(approved)).toEqual([]);
    expect(await createListCoupAchievements(deps).execute(approved)).toEqual([]);
    expect(await createListPhotoAlbums(deps).execute(approved)).toEqual([]);
    const home = await createViewHomeSummary(deps).execute(approved);
    expect(home.counts).toMatchObject({ press: 0, investment: 0, coup: 0 });
    expect(home.recentNews).toEqual([]);
    expect(home.openOpportunities).toEqual([]);
    expect(home.recentPhotos).toEqual([]);
  });

  it('숨김을 해제하면 일반 목록에 다시 나온다', async () => {
    const deps = await seededPosts();
    await createHidePost(deps).execute(admin, { kind: 'news', postId: 'news-1' });
    expect(await createUnhidePost(deps).execute(admin, { kind: 'news', postId: 'news-1' })).toEqual({
      kind: 'news',
      postId: 'news-1',
      hiddenAt: null,
    });
    expect((await createListNews(deps).execute(approved)).map((post) => post.id)).toEqual(['news-1']);
  });

  it.each([
    ['없는 게시물', { kind: 'news', postId: 'news-x' }],
    ['종류가 다른 ID', { kind: 'photo', postId: 'news-1' }],
    ['목록에 없는 종류', { kind: 'bylaws', postId: 'news-1' }],
    ['빈 ID', { kind: 'news', postId: '' }],
  ])('%s는 NotFound이고 저장하지 않는다', async (_label, target) => {
    const { deps, calls } = recordCalls(await seededPosts());
    await expect(createHidePost(deps).execute(admin, target as never)).rejects.toBeInstanceOf(NotFound);
    expect(calls.filter((call) => call.endsWith('.save'))).toEqual([]);
  });
});
