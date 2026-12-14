import type { MeResponse } from '@gmep-hej/contracts';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider, useSession } from '../../src/session/session';

function Probe() {
  const { state, me, error, refresh } = useSession();
  return (
    <div>
      <span data-testid="state">{state}</span>
      <span data-testid="role">{me.role}</span>
      <span data-testid="name">{me.name ?? ''}</span>
      <span data-testid="error">{error?.message ?? ''}</span>
      <button type="button" onClick={() => void refresh()}>
        다시 조회
      </button>
    </div>
  );
}

const text = (id: string) => screen.getByTestId(id).textContent;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SessionProvider', () => {
  it('시작할 때 /api/me를 조회해 역할과 이름을 보관한다', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL) =>
        new Response(JSON.stringify({ role: 'pending', memberId: 'm1', status: 'pending', name: '홍길동' }), {
          status: 200,
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
    expect(text('state')).toBe('loading');
    expect(text('role')).toBe('anon');
    await waitFor(() => expect(text('state')).toBe('ready'));
    expect(text('role')).toBe('pending');
    expect(text('name')).toBe('홍길동');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/me');
  });

  it('API 서버가 없으면 error 상태가 되고 비로그인으로 표시한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(text('state')).toBe('error'));
    expect(text('role')).toBe('anon');
    expect(text('error')).toBe('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  });

  it('refresh로 다시 조회한다', async () => {
    const answers: MeResponse[] = [{ role: 'anon' }, { role: 'admin', memberId: 'm9', status: 'approved', name: '관리자' }];
    const fetchMe = vi.fn(async () => answers.shift() ?? { role: 'anon' as const });
    render(
      <SessionProvider fetchMe={fetchMe}>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(text('state')).toBe('ready'));
    expect(text('role')).toBe('anon');

    await act(async () => screen.getByRole('button', { name: '다시 조회' }).click());
    await waitFor(() => expect(text('role')).toBe('admin'));
    expect(fetchMe).toHaveBeenCalledTimes(2);
  });

  it('다시 조회가 실패하면 마지막 값을 유지하고 error 상태가 된다', async () => {
    const fetchMe = vi
      .fn<() => Promise<MeResponse>>()
      .mockResolvedValueOnce({ role: 'approved', memberId: 'm1', status: 'approved', name: '홍길동' })
      .mockRejectedValueOnce(new Error('연결 실패'));
    render(
      <SessionProvider fetchMe={fetchMe}>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(text('role')).toBe('approved'));
    await act(async () => screen.getByRole('button', { name: '다시 조회' }).click());
    await waitFor(() => expect(text('state')).toBe('error'));
    expect(text('role')).toBe('approved');
  });

  it('SessionProvider 밖에서 쓰면 오류를 낸다', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow();
    spy.mockRestore();
  });
});
