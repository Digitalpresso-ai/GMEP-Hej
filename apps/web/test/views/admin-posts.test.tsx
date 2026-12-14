import type { AdminPostItem } from '@gmep-hej/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminView } from '../../src/views/admin/admin-view';
import { json, noContent, stubFetch } from '../fetch-mock';
import { APPLICATIONS } from '../fixtures';
import { ME, renderWithSession } from '../support';

const POSTS: AdminPostItem[] = [
  {
    kind: 'photo',
    id: 'p1',
    typeLabel: '활동사진',
    title: '2026 테스트 송년회',
    authorName: null,
    createdAt: '2026-03-04T00:00:00.000Z',
    hiddenAt: null,
  },
  {
    kind: 'coup',
    id: 'c1',
    typeLabel: '함께할 기회',
    title: '테스트 실증 사업 파트너 모집',
    authorName: '회원2',
    createdAt: '2026-03-03T00:00:00.000Z',
    hiddenAt: '2026-03-05T00:00:00.000Z',
  },
  {
    kind: 'news',
    id: 'n1',
    typeLabel: '언론보도',
    title: '테스트회사1, 신제품 출시',
    authorName: '회원1',
    createdAt: '2026-03-01T00:00:00.000Z',
    hiddenAt: null,
  },
];

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response> | undefined;

function stubServer(handler: Handler = () => undefined) {
  return stubFetch((url, init) => {
    const res = handler(url, init);
    if (res) return res;
    if (url === '/api/admin/applications') return json(200, APPLICATIONS);
    if (url === '/api/admin/posts') return json(200, POSTS);
    return json(404, { code: 'not_found', message: '없음' });
  });
}

const status = () => screen.getByRole('status').textContent;

async function openPostsTab() {
  renderWithSession(<AdminView />, ME.admin, '/admin');
  const tabs = await screen.findByRole('group', { name: '관리 메뉴' });
  await userEvent.click(within(tabs).getByRole('button', { name: '게시물 관리' }));
  return screen.findByRole('list', { name: '전체 게시물 목록' });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('게시물 관리 탭', () => {
  it('숨김을 포함한 게시물을 종류·작성자·숨김 표시와 함께 보여 주고, 탈퇴한 작성자는 "탈퇴한 동문"이다', async () => {
    const { calls } = stubServer();
    const list = await openPostsTab();
    const items = within(list).getAllByRole('listitem');
    expect(items.map((item) => item.querySelector('b')?.textContent)).toEqual(POSTS.map((post) => post.title));
    expect(items[0]?.textContent).toContain('활동사진');
    expect(items[0]?.textContent).toContain('탈퇴한 동문');
    expect(items[1]?.textContent).toContain('숨김');
    expect(within(items[1]!).getByRole('button', { name: `${POSTS[1]!.title} 숨김 해제` })).toBeTruthy();
    expect(within(items[2]!).getByRole('button', { name: `${POSTS[2]!.title} 숨기기` })).toBeTruthy();
    expect(calls().map((c) => c.url)).toContain('/api/admin/posts');
  });

  it('종류 필터로 한 종류만 본다', async () => {
    stubServer();
    await openPostsTab();
    const group = screen.getByRole('group', { name: '게시물 종류' });
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual([
      '전체 3',
      '소식 1',
      'Co-up 1',
      '활동사진 1',
    ]);
    await userEvent.click(within(group).getByRole('button', { name: '활동사진 1' }));
    const list = screen.getByRole('list', { name: '활동사진 게시물 목록' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(list.textContent).toContain('2026 테스트 송년회');
  });

  it('숨기기를 누르면 숨김 요청을 보내고 숨김 표시와 해제 버튼으로 바꾼다', async () => {
    const { calls } = stubServer((url, init) =>
      init?.method === 'POST' && url === '/api/admin/posts/news/n1/hide'
        ? json(200, { kind: 'news', postId: 'n1', hiddenAt: '2026-03-06T00:00:00.000Z' })
        : undefined,
    );
    await openPostsTab();
    await userEvent.click(screen.getByRole('button', { name: `${POSTS[2]!.title} 숨기기` }));
    expect(await screen.findByRole('button', { name: `${POSTS[2]!.title} 숨김 해제` })).toBeTruthy();
    expect(status()).toBe(`'${POSTS[2]!.title}'을(를) 숨겼습니다`);
    expect(calls().filter((c) => c.method === 'POST').map((c) => c.url)).toEqual(['/api/admin/posts/news/n1/hide']);
  });

  it('숨김 해제를 누르면 해제 요청을 보낸다', async () => {
    const { calls } = stubServer((url, init) =>
      init?.method === 'POST' ? json(200, { kind: 'coup', postId: 'c1', hiddenAt: null }) : undefined,
    );
    await openPostsTab();
    await userEvent.click(screen.getByRole('button', { name: `${POSTS[1]!.title} 숨김 해제` }));
    expect(await screen.findByRole('button', { name: `${POSTS[1]!.title} 숨기기` })).toBeTruthy();
    expect(calls().find((c) => c.method === 'POST')?.url).toBe('/api/admin/posts/coup/c1/unhide');
  });

  it('삭제는 확인 대화상자에서 확인한 뒤에만 요청하고 목록에서 뺀다', async () => {
    const { calls } = stubServer((_url, init) => (init?.method === 'DELETE' ? noContent() : undefined));
    await openPostsTab();

    await userEvent.click(screen.getByRole('button', { name: `${POSTS[0]!.title} 삭제` }));
    const dialog = screen.getByRole('dialog', { name: `'${POSTS[0]!.title}'을(를) 삭제할까요?` });
    await userEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(calls().some((c) => c.method === 'DELETE')).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: `${POSTS[0]!.title} 삭제` }));
    const again = screen.getByRole('dialog', { name: `'${POSTS[0]!.title}'을(를) 삭제할까요?` });
    await userEvent.click(within(again).getByRole('button', { name: '삭제' }));

    await waitFor(() => expect(screen.queryByText(POSTS[0]!.title)).toBeNull());
    expect(calls().filter((c) => c.method === 'DELETE').map((c) => c.url)).toEqual(['/api/admin/posts/photo/p1']);
    expect(status()).toBe(`'${POSTS[0]!.title}'을(를) 삭제했습니다`);
  });

  it('처리에 실패하면 서버 문구를 알리고 목록을 바꾸지 않는다', async () => {
    stubServer((_url, init) =>
      init?.method === 'POST' ? json(500, { code: 'internal', message: 'db down' }) : undefined,
    );
    await openPostsTab();
    await userEvent.click(screen.getByRole('button', { name: `${POSTS[2]!.title} 숨기기` }));
    await waitFor(() => expect(status()).toBe('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'));
    expect(screen.getByRole('button', { name: `${POSTS[2]!.title} 숨기기` })).toBeTruthy();
  });

  it('게시물이 없으면 빈 안내를 보여 준다', async () => {
    stubServer((url) => (url === '/api/admin/posts' ? json(200, []) : undefined));
    renderWithSession(<AdminView />, ME.admin, '/admin');
    const tabs = await screen.findByRole('group', { name: '관리 메뉴' });
    await userEvent.click(within(tabs).getByRole('button', { name: '게시물 관리' }));
    expect(await screen.findByText('등록된 게시물이 없습니다.')).toBeTruthy();
  });
});

describe('회원 목록 내려받기', () => {
  it('CSV를 받아 응답의 파일 이름으로 저장한다', async () => {
    // jsdom에는 createObjectURL·revokeObjectURL이 없다. 저장 후 타이머로 해제하므로 테스트가 끝나도 남겨 둔다.
    const createObjectURL = vi.fn(() => 'blob:test-1');
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = vi.fn();
    const saved: { href: string; download: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push({ href: this.href, download: this.download });
    });
    const { calls } = stubServer((url) =>
      url === '/api/admin/members.csv'
        ? new Response('\uFEFF이름\r\n', {
            status: 200,
            headers: {
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': 'attachment; filename="gmep-hej-members-2026-12-14.csv"',
            },
          })
        : undefined,
    );
    renderWithSession(<AdminView />, ME.admin, '/admin');

    await userEvent.click(await screen.findByRole('button', { name: '회원 목록 내려받기' }));

    await waitFor(() => expect(saved).toEqual([{ href: 'blob:test-1', download: 'gmep-hej-members-2026-12-14.csv' }]));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(status()).toBe('회원 목록을 내려받았습니다');
    expect(calls().find((c) => c.url === '/api/admin/members.csv')?.init?.credentials).toBe('same-origin');
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('실패하면 서버 문구를 알리고 파일을 저장하지 않는다', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    stubServer((url) =>
      url === '/api/admin/members.csv' ? json(403, { code: 'forbidden', message: '권한이 없습니다.' }) : undefined,
    );
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '회원 목록 내려받기' }));
    await waitFor(() => expect(status()).toBe('권한이 없습니다.'));
    expect(click).not.toHaveBeenCalled();
  });
});
