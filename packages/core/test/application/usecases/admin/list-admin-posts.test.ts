import { describe, expect, it } from 'vitest';
import { createHidePost } from '../../../../src/application/usecases/admin/hide-post';
import { createListAdminPosts } from '../../../../src/application/usecases/admin/list-admin-posts';
import { recordCalls } from '../../../support/call-recorder';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeInvestmentNews } from '../../../support/news-coup';
import { makeActivityPhoto } from '../../../support/photos';
import { admin, at, seededPosts } from './admin-posts-fixture';

describe('관리자 게시물 목록', () => {
  it('숨김을 포함한 소식·Co-up·활동사진을 늦게 등록한 순으로 돌려준다', async () => {
    const deps = await seededPosts();
    await createHidePost(deps).execute(admin, { kind: 'coup', postId: 'coup-1' });

    expect(await createListAdminPosts(deps).execute(admin)).toEqual([
      {
        kind: 'photo',
        id: 'photo-1',
        typeLabel: '활동사진',
        title: makeActivityPhoto(1).eventName,
        authorName: '회원1',
        createdAt: at(4),
        hiddenAt: null,
      },
      {
        kind: 'coup',
        id: 'coup-2',
        typeLabel: '함께 해낸 성과',
        title: expect.any(String),
        authorName: '회원1',
        createdAt: at(3),
        hiddenAt: null,
      },
      {
        kind: 'coup',
        id: 'coup-1',
        typeLabel: '함께할 기회',
        title: expect.any(String),
        authorName: '회원1',
        createdAt: at(2),
        hiddenAt: at(20),
      },
      {
        kind: 'news',
        id: 'news-1',
        typeLabel: '언론보도',
        title: '테스트회사1, 신제품 출시',
        authorName: '회원1',
        createdAt: at(1),
        hiddenAt: null,
      },
    ]);
  });

  it('작성자가 탈퇴했으면 작성자 이름이 null이다', async () => {
    const deps = await seededPosts();
    await deps.news.save(makeInvestmentNews(2, { authorId: null, createdAt: at(9) }));
    const [first] = await createListAdminPosts(deps).execute(admin);
    expect(first).toMatchObject({ id: 'news-2', typeLabel: '투자유치', authorName: null });
  });

  it('작성자 회원 행을 지우면 작성자 이름이 null이 된다', async () => {
    const deps = await seededPosts();
    await deps.members.delete('member-1');
    const items = await createListAdminPosts(deps).execute(admin);
    expect(items.map((item) => item.authorName)).toEqual([null, null, null, null]);
  });

  it('게시물이 없으면 빈 목록이고 회원을 조회하지 않는다', async () => {
    const { deps, calls } = recordCalls(createInMemoryDependencies());
    expect(await createListAdminPosts(deps).execute(admin)).toEqual([]);
    expect(calls.filter((call) => call.startsWith('members.'))).toEqual([]);
  });
});
