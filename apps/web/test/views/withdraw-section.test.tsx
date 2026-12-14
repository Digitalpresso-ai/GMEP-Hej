import type { MeResponse } from '@gmep-hej/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../src/components/toast';
import { SessionProvider } from '../../src/session/session';
import { JoinView } from '../../src/views/join/join-view';
import { json, noContent, stubFetch } from '../fetch-mock';
import { COHORTS, MY_APPLICATION } from '../fixtures';
import { ME } from '../support';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** /api/me/withdraw의 응답을 정하고, 탈퇴에 성공하면 로그인 상태 조회가 비로그인을 돌려주게 한다. */
function setup(withdrawResponse: () => Response = noContent) {
  let me: MeResponse = ME.approved;
  const fetchMe = vi.fn(async () => me);
  const { calls } = stubFetch((url, init) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    if (url === '/api/cohorts') return json(200, COHORTS);
    if (key === 'GET /api/me/application') return json(200, { ...MY_APPLICATION, status: 'approved' });
    if (key === 'POST /api/me/withdraw') {
      const res = withdrawResponse();
      if (res.status === 204) me = ME.anon;
      return res;
    }
    return json(404, { code: 'not_found', message: '없음' });
  });
  render(
    <MemoryRouter initialEntries={['/join']}>
      <SessionProvider fetchMe={fetchMe}>
        <ToastProvider>
          <Routes>
            <Route path="/join" element={<JoinView />} />
            <Route path="/" element={<p>비로그인 홈</p>} />
          </Routes>
        </ToastProvider>
      </SessionProvider>
    </MemoryRouter>,
  );
  return { calls, fetchMe };
}

async function submitWithdraw(password: string) {
  await userEvent.type(await screen.findByLabelText('비밀번호*'), password);
  await userEvent.click(screen.getByRole('button', { name: '탈퇴하기' }));
}

describe('탈퇴', () => {
  it('삭제되는 것과 남는 것을 안내한다', async () => {
    setup();
    const form = await screen.findByRole('form', { name: '탈퇴' });
    expect(form.textContent).toContain('바로 삭제: 로그인 계정, 프로필과 연락처, 프로필 사진');
    expect(form.textContent).toContain('작성자 표시 없이 남음: 올린 소식·Co-up·활동사진');
    expect(form.textContent).toContain('이름 없이 남음: 회비 납부 기록');
  });

  it('비밀번호를 입력하지 않으면 확인 대화상자를 열지 않고 칸 아래에 알린다', async () => {
    const { calls } = setup();
    await userEvent.click(await screen.findByRole('button', { name: '탈퇴하기' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(calls().some((c) => c.url === '/api/me/withdraw')).toBe(false);
  });

  it('확인 대화상자에서 취소하면 요청하지 않는다', async () => {
    const { calls } = setup();
    await submitWithdraw('oldpassword');
    const dialog = screen.getByRole('dialog', { name: '동문회에서 탈퇴할까요?' });
    await userEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(calls().some((c) => c.url === '/api/me/withdraw')).toBe(false);
  });

  it('확인하면 비밀번호를 보내고, 로그인 상태를 다시 조회한 뒤 비로그인 홈으로 이동한다', async () => {
    const { calls, fetchMe } = setup();
    await submitWithdraw('oldpassword');
    await userEvent.click(within(screen.getByRole('dialog', { name: '동문회에서 탈퇴할까요?' })).getByRole('button', { name: '탈퇴' }));
    expect(await screen.findByText('비로그인 홈')).toBeTruthy();
    expect(calls().find((c) => c.url === '/api/me/withdraw')?.body).toEqual({ currentPassword: 'oldpassword' });
    expect(fetchMe).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('탈퇴했습니다'));
  });

  it('비밀번호가 틀리면 서버 문구를 칸 아래에 보여 주고 화면에 남는다', async () => {
    setup(() =>
      json(422, { code: 'validation', message: '입력값을 확인해 주세요.', fields: { currentPassword: '현재 비밀번호가 맞지 않습니다.' } }),
    );
    await submitWithdraw('wrongpassword');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '탈퇴' }));
    expect(await screen.findByText('현재 비밀번호가 맞지 않습니다.')).toBeTruthy();
    expect(screen.getByRole('button', { name: '탈퇴하기' })).toBeTruthy();
  });

  it('마지막 관리자면 서버 문구를 보여 준다', async () => {
    const message = '마지막 관리자는 탈퇴할 수 없습니다. 다른 동문을 관리자로 지정한 뒤 탈퇴해 주세요.';
    setup(() => json(409, { code: 'conflict', message }));
    await submitWithdraw('oldpassword');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '탈퇴' }));
    expect(await screen.findByText(message)).toBeTruthy();
  });
});
