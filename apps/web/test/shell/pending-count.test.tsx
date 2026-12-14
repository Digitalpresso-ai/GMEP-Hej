import type { MeResponse } from '@gmep-hej/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/app';
import { json, stubFetch } from '../fetch-mock';
import { ME } from '../support';

function renderApp(me: MeResponse) {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <App fetchMe={async () => me} />
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('관리 메뉴 승인 대기 배지', () => {
  it('관리자에게 승인 대기 수를 조회해 관리 메뉴 옆에 보여 준다', async () => {
    const { calls } = stubFetch(() => json(200, { pendingCount: 2 }));
    renderApp(ME.admin);
    expect(await screen.findByLabelText('승인 대기 2명')).toBeTruthy();
    expect(calls().map((c) => c.url)).toContain('/api/admin/applications/pending-count');
  });

  it('관리자가 아니면 조회하지 않는다', async () => {
    const { calls } = stubFetch(() => json(200, { pendingCount: 2 }));
    renderApp(ME.approved);
    await screen.findByRole('link', { name: '정관' });
    // 홈 화면이 /api/home을 요청하므로 호출 자체가 아니라 승인 대기 수 조회 주소만 확인한다.
    await waitFor(() =>
      expect(calls().map((c) => c.url)).not.toContain('/api/admin/applications/pending-count'),
    );
    expect(screen.queryByLabelText(/승인 대기/)).toBeNull();
  });

  it('조회가 실패해도 화면은 그대로 보이고 배지만 없다', async () => {
    stubFetch(() => json(500, { code: 'internal', message: 'x' }));
    renderApp(ME.admin);
    expect(await screen.findByRole('link', { name: '관리' })).toBeTruthy();
    expect(screen.queryByLabelText(/승인 대기/)).toBeNull();
  });
});
