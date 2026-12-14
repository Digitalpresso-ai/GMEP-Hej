import type { MeResponse } from '@gmep-hej/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/app';
import { ME } from './support';

function renderApp(path: string, fetchMe: (signal?: AbortSignal) => Promise<MeResponse> = async () => ME.anon) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App fetchMe={fetchMe} />
    </MemoryRouter>,
  );
}

describe('라우팅', () => {
  it('홈은 제목 GMEP Hej 동문회를 표시한다', async () => {
    renderApp('/');
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('GMEP Hej 동문회');
  });

  it.each([
    ['/members', '동문수첩'],
    ['/news', '동문 소식'],
    ['/coup', 'Co-up'],
    ['/photos', '활동사진'],
    ['/bylaws', '동문회 정관'],
    ['/dues', '회비'],
    ['/admin', '관리'],
    ['/join', '회원가입'],
    ['/login', '로그인'],
    ['/reset-password', '비밀번호 재설정'],
  ])('%s 경로는 %s 화면 머리를 표시한다', async (path, title) => {
    renderApp(path);
    expect(await screen.findByRole('heading', { level: 2, name: title })).toBeTruthy();
    expect(screen.getByRole('main')).toBeTruthy();
  });

  it('없는 경로는 안내 화면을 표시한다', async () => {
    renderApp('/nowhere');
    expect(await screen.findByRole('heading', { level: 2, name: '페이지를 찾을 수 없습니다' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '홈으로' }).getAttribute('href')).toBe('/');
  });

  it('메뉴를 누르면 화면이 바뀐다', async () => {
    renderApp('/', async () => ME.approved);
    await userEvent.click(await screen.findByRole('link', { name: '동문 소식' }));
    expect(await screen.findByRole('heading', { level: 2, name: '동문 소식' })).toBeTruthy();
  });

  it.each([
    ['/news', '동문 소식은 승인된 동문에게만 열립니다'],
    ['/coup', 'Co-up은 승인된 동문에게만 열립니다'],
    ['/bylaws', '정관은 승인된 동문에게만 열립니다'],
  ])('비로그인이 %s 주소로 들어오면 접근 안내를 보여 준다', async (path, title) => {
    renderApp(path);
    expect(await screen.findByRole('heading', { level: 3, name: title })).toBeTruthy();
  });
});

describe('로그인 상태 조회 실패', () => {
  it('API 서버가 없어도 화면을 표시하고 연결 안내와 다시 시도 버튼을 보여 준다', async () => {
    const fetchMe = vi
      .fn<(signal?: AbortSignal) => Promise<MeResponse>>()
      .mockRejectedValueOnce(new Error('연결 실패'))
      .mockResolvedValueOnce(ME.approved);
    renderApp('/members', fetchMe);
    expect(await screen.findByText(/동문회 서버에 연결하지 못했습니다/)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: '동문수첩' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: '동문 명부는 승인된 동문에게만 열립니다' })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await waitFor(() => expect(screen.queryByText(/동문회 서버에 연결하지 못했습니다/)).toBeNull());
    expect(screen.getByRole('link', { name: '회비' })).toBeTruthy();
  });
});
