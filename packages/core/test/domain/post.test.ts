import { describe, expect, it } from 'vitest';
import { can } from '../../src/domain/policy';
import {
  applyLimit,
  hidePost,
  includingHiddenPosts,
  isHiddenPost,
  isHttpsUrl,
  postOwnership,
  unhidePost,
  visiblePostsOnly,
} from '../../src/domain/post';
import { makeNewsPost } from '../support/news-coup/fixtures';

const at = new Date('2026-05-01T00:00:00.000Z');

describe('숨김', () => {
  it('hidePost는 숨긴 시각을 넣고, 이미 숨긴 게시물은 처음 시각을 유지한다', () => {
    const post = makeNewsPost(1);
    const hidden = hidePost(post, at);
    expect(hidden.hiddenAt).toEqual(at);
    expect(isHiddenPost(hidden)).toBe(true);
    expect(post.hiddenAt).toBeNull();
    expect(hidePost(hidden, new Date('2026-06-01T00:00:00.000Z')).hiddenAt).toEqual(at);
  });

  it('unhidePost는 숨김을 푼다', () => {
    const shown = unhidePost(hidePost(makeNewsPost(1), at));
    expect(shown.hiddenAt).toBeNull();
    expect(isHiddenPost(shown)).toBe(false);
  });

  it('조회 옵션 상수', () => {
    expect(visiblePostsOnly).toEqual({ includeHidden: false });
    expect(includingHiddenPosts).toEqual({ includeHidden: true });
  });
});

describe('postOwnership', () => {
  it('작성자 본인과 관리자만 소유 조건을 통과하고, 작성자가 탈퇴한 게시물은 관리자만 통과한다', () => {
    const own = postOwnership(makeNewsPost(1, { authorId: 'member-1' }));
    const orphan = postOwnership(makeNewsPost(2, { authorId: null }));
    expect(can({ role: 'approved', memberId: 'member-1' }, 'news.update', own)).toBe(true);
    expect(can({ role: 'approved', memberId: 'member-2' }, 'news.update', own)).toBe(false);
    expect(can({ role: 'approved', memberId: 'member-1' }, 'news.update', orphan)).toBe(false);
    expect(can({ role: 'admin', memberId: 'member-3' }, 'news.update', orphan)).toBe(true);
  });
});

describe('isHttpsUrl', () => {
  it.each(['https://example.test', 'HTTPS://example.test/a?b=1'])('%s는 허용', (url) => {
    expect(isHttpsUrl(url)).toBe(true);
  });

  it.each(['http://example.test', 'javascript:alert(1)', 'https://', 'example.test', '/_blob/1', ''])(
    '%s는 거부',
    (url) => {
      expect(isHttpsUrl(url)).toBe(false);
    },
  );
});

describe('applyLimit', () => {
  it('limit이 없으면 전부, 있으면 앞에서부터 자른다', () => {
    expect(applyLimit([1, 2, 3], undefined)).toEqual([1, 2, 3]);
    expect(applyLimit([1, 2, 3], 2)).toEqual([1, 2]);
    expect(applyLimit([1, 2, 3], 5)).toEqual([1, 2, 3]);
  });
});
