import type { MemberCard } from '@gmep-hej/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { App } from '../../src/app';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminView } from '../../src/views/admin/admin-view';
import { json, stubFetch } from '../fetch-mock';
import { APPLICATIONS, MEMBERS } from '../fixtures';
import { ME, renderWithSession } from '../support';

const SELF: MemberCard = { ...(MEMBERS[2] as MemberCard), id: 'm-admin', name: '박관리' };

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

function stubServer(action: Handler = () => json(200, { memberId: 'x', status: 'approved' })) {
  return stubFetch((url, init) => {
    if (url === '/api/admin/applications') return json(200, APPLICATIONS);
    if (url === '/api/members') return json(200, [MEMBERS[0], SELF]);
    if (url.startsWith('/api/admin/members/')) return action(url, init);
    return json(404, { code: 'not_found', message: '없음' });
  });
}

const status = () => screen.getByRole('status').textContent;
const list = () => screen.getByRole('list');

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('관리 화면', () => {
  it('관리자가 아니면 목록을 요청하지 않는다', async () => {
    const { fn } = stubServer();
    renderWithSession(<AdminView />, ME.approved, '/admin');
    expect(await screen.findByRole('heading', { name: '관리 화면은 관리자에게만 열립니다' })).toBeTruthy();
    expect(fn).not.toHaveBeenCalled();
  });

  it('상태 칩에 건수를 표시하고 승인 대기 신청부터 보여 준다', async () => {
    stubServer();
    renderWithSession(<AdminView />, ME.admin, '/admin');
    const chips = await screen.findByRole('group', { name: '신청 상태' });
    expect(within(chips).getAllByRole('button').map((b) => b.textContent)).toEqual(['승인 대기 1', '반려 1', '승인 동문 2']);
    expect(within(list()).getByText('최민지')).toBeTruthy();
    expect(within(list()).getByText(/minji@example.test/)).toBeTruthy();
    expect(screen.getByRole('button', { name: '최민지 승인' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '최민지 반려' })).toBeTruthy();
  });

  it('승인하면 요청 후 목록을 다시 불러오고 알림을 띄운다', async () => {
    const { calls } = stubServer(() =>
      json(200, { memberId: 'a1', status: 'approved', approvedAt: '2026-12-14T09:00:00+09:00', mailSent: true }),
    );
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '최민지 승인' }));
    await waitFor(() => expect(status()).toBe('최민지님을 승인했습니다'));
    expect(calls().some((c) => c.method === 'POST' && c.url === '/api/admin/members/a1/approve')).toBe(true);
    await waitFor(() => expect(calls().filter((c) => c.url === '/api/admin/applications')).toHaveLength(2));
  });

  it('승인 메일을 보내지 못하면 그 사실을 알림에 적는다', async () => {
    stubServer(() => json(200, { memberId: 'a1', status: 'approved', approvedAt: '2026-12-14T09:00:00+09:00', mailSent: false }));
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '최민지 승인' }));
    await waitFor(() => expect(status()).toBe('최민지님을 승인했습니다. 승인 메일은 보내지 못했으니 직접 알려 주세요'));
  });

  it('요청이 끝날 때까지 다른 버튼을 막는다', async () => {
    let release: (r: Response) => void = () => {};
    const { calls } = stubServer(() => new Promise<Response>((resolve) => (release = resolve)));
    renderWithSession(<AdminView />, ME.admin, '/admin');
    const approve = await screen.findByRole('button', { name: '최민지 승인' });
    await userEvent.click(approve);
    expect(approve.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: '최민지 반려' }).hasAttribute('disabled')).toBe(true);
    await userEvent.click(approve);
    expect(calls().filter((c) => c.method === 'POST')).toHaveLength(1);
    release(json(200, { memberId: 'a1', status: 'approved', approvedAt: '2026-12-14T09:00:00+09:00', mailSent: true }));
    await waitFor(() => expect(screen.getByRole('button', { name: '최민지 반려' }).hasAttribute('disabled')).toBe(false));
  });

  it('반려는 확인 대화상자를 거치고, 취소하면 요청하지 않는다', async () => {
    const { calls } = stubServer(() => json(200, { memberId: 'a1', status: 'rejected' }));
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '최민지 반려' }));
    const dialog = screen.getByRole('dialog', { name: '최민지님의 가입 신청을 반려할까요?' });
    await userEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(calls().some((c) => c.method === 'POST')).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: '최민지 반려' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '반려' }));
    await waitFor(() => expect(status()).toBe('최민지님의 신청을 반려했습니다'));
    expect(calls().some((c) => c.url === '/api/admin/members/a1/reject')).toBe(true);
  });

  it('반려 목록에서 다시 승인할 수 있다', async () => {
    stubServer(() => json(200, { memberId: 'a2', status: 'approved', approvedAt: '2026-12-14T09:00:00+09:00', mailSent: true }));
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '반려 1' }));
    expect(within(list()).getByText('정우성')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '정우성 반려' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '정우성 승인' }));
    await waitFor(() => expect(status()).toBe('정우성님을 승인했습니다'));
  });

  it('승인 동문은 승인 취소·관리자 지정·해제를 할 수 있고, 나 자신에게는 버튼이 없다', async () => {
    const { calls } = stubServer((url) =>
      url.endsWith('grant-admin') ? json(200, { memberId: 'm1', isAdmin: true }) : json(200, { memberId: 'm1', status: 'pending' }),
    );
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '승인 동문 2' }));
    const self = within(list()).getByText('박관리').closest('li') as HTMLElement;
    expect(within(self).queryAllByRole('button')).toHaveLength(0);
    expect(within(self).getByText('관리자')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: '홍길동 관리자 지정' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: '홍길동님을 관리자로 지정할까요?' })).getByRole('button', { name: '지정' }));
    await waitFor(() => expect(status()).toBe('홍길동님을 관리자로 지정했습니다'));
    // 관리자로 확인된 동문은 지정·승인 취소 대신 해제만 보인다.
    expect(screen.queryByRole('button', { name: '홍길동 관리자 지정' })).toBeNull();
    expect(screen.queryByRole('button', { name: '홍길동 승인 취소' })).toBeNull();
    expect(screen.getByRole('button', { name: '홍길동 관리자 해제' })).toBeTruthy();
    expect(calls().some((c) => c.url === '/api/admin/members/m1/grant-admin')).toBe(true);
  });

  it('승인 취소는 확인 후 요청한다', async () => {
    const { calls } = stubServer(() => json(200, { memberId: 'm1', status: 'pending' }));
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '승인 동문 2' }));
    await userEvent.click(screen.getByRole('button', { name: '홍길동 승인 취소' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '승인 취소' }));
    await waitFor(() => expect(status()).toBe('홍길동님의 승인을 취소했습니다'));
    expect(calls().some((c) => c.url === '/api/admin/members/m1/revoke-approval')).toBe(true);
  });

  it('서버가 거부하면 서버 문구를 알림으로 보여 준다', async () => {
    stubServer(() => json(409, { code: 'conflict', message: '관리자가 아닙니다.' }));
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '승인 동문 2' }));
    await userEvent.click(screen.getByRole('button', { name: '홍길동 관리자 해제' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '해제' }));
    await waitFor(() => expect(status()).toBe('관리자가 아닙니다.'));
  });

  it('신청이 없으면 빈 안내를 보여 준다', async () => {
    stubFetch(() => json(200, []));
    renderWithSession(<AdminView />, ME.admin, '/admin');
    expect(await screen.findByText('승인을 기다리는 신청이 없습니다.')).toBeTruthy();
  });

  it('목록을 불러오지 못하면 다시 불러오기 버튼을 보여 준다', async () => {
    stubFetch(() => json(500, { code: 'internal', message: 'x' }));
    renderWithSession(<AdminView />, ME.admin, '/admin');
    expect((await screen.findByRole('alert')).textContent).toBe('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    expect(screen.getByRole('button', { name: '다시 불러오기' })).toBeTruthy();
  });

  it('처리한 뒤 관리 메뉴의 승인 대기 배지를 다시 조회한다', async () => {
    let pendingCount = 1;
    stubFetch((url) => {
      if (url === '/api/admin/applications/pending-count') return json(200, { pendingCount });
      if (url === '/api/admin/applications') return json(200, APPLICATIONS);
      if (url === '/api/members') return json(200, [SELF]);
      pendingCount = 0;
      return json(200, { memberId: 'a1', status: 'approved', approvedAt: '2026-12-14T09:00:00+09:00', mailSent: true });
    });
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App fetchMe={async () => ME.admin} />
      </MemoryRouter>,
    );
    expect(await screen.findByLabelText('승인 대기 1명')).toBeTruthy();
    await userEvent.click(await screen.findByRole('button', { name: '최민지 승인' }));
    await waitFor(() => expect(screen.queryByLabelText('승인 대기 1명')).toBeNull());
  });
});
