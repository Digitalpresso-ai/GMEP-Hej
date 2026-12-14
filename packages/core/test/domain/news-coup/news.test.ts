import { describe, expect, it } from 'vitest';
import {
  compareNews,
  createNewsPost,
  newsKindLabels,
  newsKinds,
  pickNewsContent,
  updateNewsPost,
} from '../../../src/domain/news-coup/news';
import { makeInvestmentNews, makeNewsPost } from '../../support/news-coup/fixtures';

const createdAt = new Date('2026-05-01T00:00:00.000Z');

describe('소식 종류', () => {
  it('언론보도와 투자유치 두 가지다', () => {
    expect(newsKinds).toEqual(['press', 'investment']);
    expect(newsKinds.map((kind) => newsKindLabels[kind])).toEqual(['언론보도', '투자유치']);
  });
});

describe('pickNewsContent', () => {
  it('언론보도에서는 금액을 뺀다', () => {
    const content = pickNewsContent({ kind: 'press', title: '제목', source: '매체', date: '2026-01-01', amount: '10억' });
    expect(content).toEqual({ kind: 'press', title: '제목', source: '매체', date: '2026-01-01' });
  });

  it('투자유치는 금액을 남기고, 입력에 섞인 다른 속성은 복사하지 않는다', () => {
    const input = { kind: 'investment' as const, title: '제목', source: '투자사', date: '2026-01-01', amount: '10억', authorId: 'member-9' };
    expect(pickNewsContent(input)).toEqual({ kind: 'investment', title: '제목', source: '투자사', date: '2026-01-01', amount: '10억' });
  });
});

describe('createNewsPost / updateNewsPost', () => {
  it('새 소식은 숨김이 아니고 작성자가 있다', () => {
    const post = createNewsPost({
      id: 'news-1',
      authorId: 'member-1',
      createdAt,
      content: { kind: 'press', title: '제목', source: '매체', date: '2026-01-01', summary: '요약' },
    });
    expect(post).toEqual({
      id: 'news-1',
      kind: 'press',
      title: '제목',
      source: '매체',
      date: '2026-01-01',
      summary: '요약',
      authorId: 'member-1',
      hiddenAt: null,
      createdAt,
    });
  });

  it('수정은 작성자·숨김·생성 시각을 유지하고 내용만 바꾼다. 없는 선택 항목은 지워진다', () => {
    const post = makeInvestmentNews(1, { authorId: null, hiddenAt: createdAt });
    const updated = updateNewsPost(post, { kind: 'press', title: '새 제목', source: '새 매체', date: '2026-02-02' });
    expect(updated).toEqual({
      id: 'news-1',
      kind: 'press',
      title: '새 제목',
      source: '새 매체',
      date: '2026-02-02',
      authorId: null,
      hiddenAt: createdAt,
      createdAt: post.createdAt,
    });
  });
});

describe('compareNews', () => {
  it('날짜 최신순, 같으면 늦게 등록한 순, 같으면 id 오름차순', () => {
    const posts = [
      makeNewsPost(1, { id: 'a', date: '2026-01-01' }),
      makeNewsPost(2, { id: 'b', date: '2026-02-01', createdAt: new Date('2026-01-01T00:00:00Z') }),
      makeNewsPost(3, { id: 'c', date: '2026-02-01', createdAt: new Date('2026-01-02T00:00:00Z') }),
      makeNewsPost(4, { id: 'e', date: '2026-02-01', createdAt: new Date('2026-01-01T00:00:00Z') }),
      makeNewsPost(5, { id: 'd', date: '2026-02-01', createdAt: new Date('2026-01-01T00:00:00Z') }),
    ];
    expect([...posts].sort(compareNews).map((p) => p.id)).toEqual(['c', 'b', 'd', 'e', 'a']);
  });
});
