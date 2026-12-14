import type { MeResponse } from '@gmep-hej/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/app';
import { WRONG_CREDENTIALS, returnPathOf } from '../../src/views/login/login-view';
import { json, stubFetch } from '../fetch-mock';
import { ME } from '../support';

function renderLogin(fetchMe: () => Promise<MeResponse>, entry: string | { pathname: string; state: unknown } = '/login') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <App fetchMe={fetchMe} />
    </MemoryRouter>,
  );
}

async function fill(email: string, password: string) {
  const emailInput = await screen.findByLabelText('이메일*');
  if (email) await userEvent.type(emailInput, email);
  if (password) await userEvent.type(screen.getByLabelText('비밀번호*'), password);
  await userEvent.click(screen.getByRole('button', { name: '로그인' }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('로그인 화면', () => {
  it('빈 칸으로 보내면 요청 없이 입력 칸 아래 오류를 보여 준다', async () => {
    const { fn } = stubFetch(() => json(200, []));
    renderLogin(async () => ME.anon);
    await fill('', '');
    expect(screen.getByLabelText('이메일*').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('이메일 형식을 확인해 주세요.')).toBeTruthy();
    expect(screen.getByText('값을 입력해 주세요.')).toBeTruthy();
    expect(fn.mock.calls.some(([url]) => String(url) === '/api/auth/login')).toBe(false);
  });

  it('비밀번호가 틀리면 안내 문구를 보여 준다', async () => {
    stubFetch(() => json(401, { code: 'unauthenticated', message: 'invalid credentials' }));
    renderLogin(async () => ME.anon);
    await fill('hong@example.test', 'wrong-password');
    expect((await screen.findByRole('alert')).textContent).toBe(WRONG_CREDENTIALS);
    expect(screen.getByRole('button', { name: '로그인' }).hasAttribute('disabled')).toBe(false);
  });

  it('서버 검증 오류는 해당 입력 칸 아래에 보여 준다', async () => {
    stubFetch(() => json(422, { code: 'validation', message: '입력값을 확인해 주세요.', fields: { email: '이메일 형식을 확인해 주세요.' } }));
    renderLogin(async () => ME.anon);
    await fill('hong@example.test', 'password');
    expect(await screen.findByText('이메일 형식을 확인해 주세요.')).toBeTruthy();
  });

  it('성공하면 로그인 상태를 다시 조회하고 동문수첩으로 이동한다', async () => {
    const { calls } = stubFetch((url) =>
      url === '/api/auth/login' ? json(200, ME.approved) : json(200, []),
    );
    const fetchMe = vi.fn<() => Promise<MeResponse>>().mockResolvedValueOnce(ME.anon).mockResolvedValue(ME.approved);
    renderLogin(fetchMe);
    await fill(' Hong@Example.test ', 'password1');
    expect(await screen.findByRole('heading', { level: 2, name: '동문수첩' })).toBeTruthy();
    expect(calls().find((c) => c.url === '/api/auth/login')?.body).toEqual({ email: 'hong@example.test', password: 'password1' });
    expect(fetchMe).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('status').textContent).toBe('이영희님, 반갑습니다');
  });

  it('접근 안내에서 들어왔으면 원래 화면으로 돌아간다', async () => {
    stubFetch((url) => (url === '/api/auth/login' ? json(200, ME.approved) : json(200, [])));
    const fetchMe = vi.fn<() => Promise<MeResponse>>().mockResolvedValueOnce(ME.anon).mockResolvedValue(ME.approved);
    renderLogin(fetchMe, '/photos');
    const main = await screen.findByRole('main');
    await userEvent.click(await within(main).findByRole('link', { name: '로그인' }));
    await fill('hong@example.test', 'password1');
    expect(await screen.findByRole('heading', { level: 2, name: '활동사진' })).toBeTruthy();
  });

  it('비밀번호 재설정과 회원가입 링크가 있다', async () => {
    stubFetch(() => json(200, []));
    renderLogin(async () => ME.anon);
    expect((await screen.findByRole('link', { name: '비밀번호 재설정' })).getAttribute('href')).toBe('/reset-password');
    expect(screen.getAllByRole('link', { name: '회원가입' }).some((a) => a.getAttribute('href') === '/join')).toBe(true);
  });

  it('이미 로그인했으면 안내와 동문수첩 링크를 보여 준다', async () => {
    stubFetch(() => json(200, []));
    renderLogin(async () => ME.pending);
    expect(await screen.findByText('홍길동님으로 로그인되어 있습니다.')).toBeTruthy();
    expect(screen.queryByLabelText('이메일*')).toBeNull();
  });

  it('로그인 뒤 상태 조회가 끝나기 전에도 로그인 폼은 그대로 비활성 상태다', async () => {
    stubFetch((url) => (url === '/api/auth/login' ? json(200, ME.approved) : json(200, [])));
    let resolveMe: (me: MeResponse) => void = () => {};
    const fetchMe = vi
      .fn<() => Promise<MeResponse>>()
      .mockResolvedValueOnce(ME.anon)
      .mockImplementationOnce(() => new Promise((resolve) => (resolveMe = resolve)));
    renderLogin(fetchMe);
    await fill('hong@example.test', 'password1');
    await waitFor(() => expect(fetchMe).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: '로그인하는 중…' }).hasAttribute('disabled')).toBe(true);
    resolveMe(ME.approved);
    expect(await screen.findByRole('heading', { level: 2, name: '동문수첩' })).toBeTruthy();
  });
});

describe('returnPathOf', () => {
  it.each([
    [{ from: '/photos' }, '/photos'],
    [{ from: '//evil.example.test' }, '/members'],
    [{ from: 'https://evil.example.test' }, '/members'],
    [{ from: '/login' }, '/members'],
    [null, '/members'],
  ])('%o → %s', (state, expected) => {
    expect(returnPathOf(state)).toBe(expected);
  });
});
