import { describe, expect, it } from 'vitest';
import { createCreateNews } from '../../../../src/application/usecases/news-coup/create-news';
import { createDeleteNews } from '../../../../src/application/usecases/news-coup/delete-news';
import { createListNews } from '../../../../src/application/usecases/news-coup/list-news';
import { createUpdateNews } from '../../../../src/application/usecases/news-coup/update-news';
import { Forbidden, NotFound, Validation } from '../../../../src/domain/errors';
import { recordCalls } from '../../../support/call-recorder';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember } from '../../../support/fixtures';
import { makeInvestmentNews, makeMinimalNewsPost, makeNewsPost } from '../../../support/news-coup/fixtures';

const author = { role: 'approved', memberId: 'member-1' } as const;
const other = { role: 'approved', memberId: 'member-2' } as const;
const admin = { role: 'admin', memberId: 'member-3' } as const;

function seeded() {
  return createInMemoryDependencies({
    members: [makeApprovedMember(1), makeApprovedMember(2), makeAdminMember(3), makeMember(4, { status: 'pending' })],
    now: new Date('2026-05-01T00:00:00.000Z'),
  });
}

const content = { kind: 'press', title: '테스트회사1, 수출 계약', source: '테스트매체', date: '2026-04-02' } as const;

describe('소식 목록', () => {
  it('날짜 최신순이고 숨김 소식을 빼며, 작성자 이름·회사와 수정 가능 여부를 붙인다', async () => {
    const deps = seeded();
    await deps.news.save(makeNewsPost(1, { date: '2026-03-01' }));
    await deps.news.save(makeInvestmentNews(2, { date: '2026-03-05', authorId: 'member-2' }));
    await deps.news.save(makeMinimalNewsPost(3, { date: '2026-03-09', hiddenAt: new Date() }));
    await deps.news.save(makeMinimalNewsPost(4, { date: '2026-03-07', authorId: null }));

    const result = await createListNews(deps).execute(author);

    expect(result.map((item) => item.id)).toEqual(['news-4', 'news-2', 'news-1']);
    expect(result[0]).toEqual({
      id: 'news-4',
      kind: 'press',
      title: '소식4',
      source: '테스트매체4',
      date: '2026-03-07',
      author: null,
      createdAt: expect.any(Date),
      canEdit: false,
    });
    expect(result[1]).toMatchObject({ author: { id: 'member-2', name: '회원2', company: '테스트회사2' }, canEdit: false, amount: 'Pre-A 10억 원' });
    expect(result[2]).toMatchObject({ author: { id: 'member-1' }, canEdit: true, url: 'https://news.example.test/articles/1' });
    expect(result[2]).not.toHaveProperty('amount');
  });

  it('관리자는 모든 소식을 수정할 수 있고, 탈퇴한 작성자의 소식도 포함된다', async () => {
    const deps = seeded();
    await deps.news.save(makeNewsPost(1, { authorId: null }));
    const [item] = await createListNews(deps).execute(admin);
    expect(item).toMatchObject({ author: null, canEdit: true });
  });

  it('승인이 취소된 작성자도 이름을 찾는다', async () => {
    const deps = seeded();
    await deps.news.save(makeNewsPost(1, { authorId: 'member-4' }));
    const [item] = await createListNews(deps).execute(author);
    expect(item?.author).toEqual({ id: 'member-4', name: '회원4', company: '테스트회사4' });
  });
});

describe('소식 등록', () => {
  it('viewer를 작성자로, Clock 시각과 새 ID로 저장한다. 언론보도의 금액은 저장하지 않는다', async () => {
    const deps = seeded();
    const result = await createCreateNews(deps).execute(author, { ...content, amount: '10억', url: 'https://news.example.test/1' });
    const [saved] = deps.news.all();
    expect(saved).toEqual({
      id: 'id-1',
      ...content,
      url: 'https://news.example.test/1',
      authorId: 'member-1',
      hiddenAt: null,
      createdAt: new Date('2026-05-01T00:00:00.000Z'),
    });
    expect(result).toMatchObject({ id: 'id-1', author: { id: 'member-1', name: '회원1' }, canEdit: true });
  });

  it.each([
    [{ url: 'http://news.example.test' }, 'url'],
    [{ date: '2026-02-30' }, 'date'],
  ])('형식이 틀린 입력 %o은 저장하지 않는다', async (patch, path) => {
    const deps = seeded();
    const run = createCreateNews(deps).execute(author, { ...content, ...patch });
    await expect(run).rejects.toBeInstanceOf(Validation);
    await expect(run).rejects.toMatchObject({ issues: [{ path }] });
    expect(deps.news.all()).toEqual([]);
  });
});

describe('소식 수정', () => {
  it('작성자는 내용을 바꾸고 작성자·생성 시각은 그대로다. 생략한 선택 항목은 지운다', async () => {
    const deps = seeded();
    await deps.news.save(makeNewsPost(1));
    const result = await createUpdateNews(deps).execute(author, { newsId: 'news-1', ...content });
    expect(deps.news.all()[0]).toEqual({ id: 'news-1', ...content, authorId: 'member-1', hiddenAt: null, createdAt: expect.any(Date) });
    expect(result.title).toBe(content.title);
  });

  it('남의 소식은 Forbidden이고 저장하지 않는다', async () => {
    const deps = seeded();
    await deps.news.save(makeNewsPost(1));
    await expect(createUpdateNews(deps).execute(other, { newsId: 'news-1', ...content })).rejects.toBeInstanceOf(Forbidden);
    expect(deps.news.all()[0]?.title).toBe(makeNewsPost(1).title);
  });

  it('관리자는 남의 소식과 작성자가 탈퇴한 소식을 고친다', async () => {
    const deps = seeded();
    await deps.news.save(makeNewsPost(1, { authorId: null }));
    const result = await createUpdateNews(deps).execute(admin, { newsId: 'news-1', ...content });
    expect(result).toMatchObject({ author: null, title: content.title });
  });

  it('작성자가 탈퇴한 소식은 승인 동문이 고칠 수 없다', async () => {
    const deps = seeded();
    await deps.news.save(makeNewsPost(1, { authorId: null }));
    await expect(createUpdateNews(deps).execute(author, { newsId: 'news-1', ...content })).rejects.toBeInstanceOf(Forbidden);
  });

  it('없거나 숨김 처리된 소식은 NotFound', async () => {
    const deps = seeded();
    await deps.news.save(makeNewsPost(1, { hiddenAt: new Date() }));
    await expect(createUpdateNews(deps).execute(author, { newsId: 'news-1', ...content })).rejects.toBeInstanceOf(NotFound);
    await expect(createUpdateNews(deps).execute(admin, { newsId: 'nope', ...content })).rejects.toBeInstanceOf(NotFound);
  });

  it('승인 대기자는 대상을 조회하기 전에 거부된다', async () => {
    const { deps, calls } = recordCalls(seeded());
    const run = createUpdateNews(deps).execute({ role: 'pending', memberId: 'member-4' }, { newsId: 'news-1', ...content });
    await expect(run).rejects.toBeInstanceOf(Forbidden);
    expect(calls).toEqual([]);
  });
});

describe('소식 삭제', () => {
  it('작성자와 관리자는 지우고, 남은 Forbidden이다', async () => {
    const deps = seeded();
    await deps.news.save(makeNewsPost(1));
    await deps.news.save(makeNewsPost(2, { authorId: 'member-2' }));
    await expect(createDeleteNews(deps).execute(other, { newsId: 'news-1' })).rejects.toBeInstanceOf(Forbidden);
    await createDeleteNews(deps).execute(author, { newsId: 'news-1' });
    await createDeleteNews(deps).execute(admin, { newsId: 'news-2' });
    expect(deps.news.all()).toEqual([]);
  });

  it('없는 소식은 NotFound', async () => {
    await expect(createDeleteNews(seeded()).execute(admin, { newsId: 'nope' })).rejects.toBeInstanceOf(NotFound);
  });
});
