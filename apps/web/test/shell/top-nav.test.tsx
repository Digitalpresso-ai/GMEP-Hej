import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JoinButton } from '../../src/shell/join-button';
import { joinActionOf } from '../../src/shell/menu';
import { TopNav } from '../../src/shell/top-nav';
import { ME, renderWithSession } from '../support';

const memberMenu = ['홈', '동문수첩', '동문 소식', 'Co-up', '활동사진', '정관', '회비'];

async function menuLabels(): Promise<string[]> {
  const nav = await screen.findByRole('navigation', { name: '주 메뉴' });
  return within(nav)
    .getAllByRole('link')
    .map((a) => a.textContent ?? '')
    .filter((t) => t !== 'GMEP Hej 동문회' && t !== '로그인');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TopNav 메뉴', () => {
  it.each([
    ['anon', ['홈']],
    ['pending', ['홈']],
    ['rejected', ['홈']],
    ['approved', memberMenu],
    ['admin', [...memberMenu, '관리']],
  ] as const)('%s 역할에 맞는 메뉴를 표시한다', async (role, expected) => {
    renderWithSession(<TopNav />, ME[role]);
    await waitFor(async () => expect(await menuLabels()).toEqual(expected));
  });

  it('현재 경로의 메뉴에 aria-current="page"를 붙인다', async () => {
    renderWithSession(<TopNav />, ME.approved, '/dues');
    const dues = await screen.findByRole('link', { name: '회비' });
    expect(dues.getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: '홈' }).hasAttribute('aria-current')).toBe(false);
  });

  it('관리 메뉴에 승인 대기 수를 표시한다', async () => {
    renderWithSession(<TopNav pendingCount={2} />, ME.admin);
    expect(await screen.findByLabelText('승인 대기 2명')).toBeTruthy();
  });

  it('비로그인이면 로그인 링크, 로그인했으면 로그아웃 버튼을 둔다', async () => {
    const { unmount } = renderWithSession(<TopNav />, ME.anon);
    expect((await screen.findByRole('link', { name: '로그인' })).getAttribute('href')).toBe('/login');
    expect(screen.queryByRole('button', { name: '로그아웃' })).toBeNull();
    unmount();

    renderWithSession(<TopNav />, ME.approved);
    expect(await screen.findByRole('button', { name: '로그아웃' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: '로그인' })).toBeNull();
  });

  it('로그아웃하면 POST /api/auth/logout을 보내고 알림을 띄운다', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    renderWithSession(<TopNav />, ME.approved);
    await userEvent.click(await screen.findByRole('button', { name: '로그아웃' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('로그아웃했습니다'));
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/auth/logout');
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('POST');
  });

  it('로그아웃이 실패하면 오류 문구를 알림으로 띄운다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    renderWithSession(<TopNav />, ME.approved);
    await userEvent.click(await screen.findByRole('button', { name: '로그아웃' }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'),
    );
  });
});

describe('가입 상태 버튼', () => {
  it.each([
    ['anon', '회원가입', true],
    ['pending', '승인 대기 중', false],
    ['rejected', '신청 내용 수정', true],
    ['approved', '내 정보 수정', true],
    ['admin', '내 정보 수정', true],
  ] as const)('%s → %s', (key, label, primary) => {
    expect(joinActionOf(ME[key])).toEqual({ label, primary });
  });

  it('역할에 맞는 문구로 /join에 연결한다', async () => {
    renderWithSession(<JoinButton />, ME.pending);
    const link = await screen.findByRole('link', { name: '승인 대기 중' });
    expect(link.getAttribute('href')).toBe('/join');
    expect(link.className).not.toContain('bg-brick');
  });
});
