import type { ApplicationItem } from '@gmep-hej/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { App } from '../../src/app';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminView } from '../../src/views/admin/admin-view';
import { json, stubFetch } from '../fetch-mock';
import { APPLICATIONS } from '../fixtures';
import { ME, renderWithSession } from '../support';

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

function stubServer(action: Handler = () => json(200, { memberId: 'x', status: 'approved' }), rows: () => ApplicationItem[] = () => APPLICATIONS) {
  return stubFetch((url, init) => {
    if (url === '/api/admin/applications') return json(200, rows());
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
    expect(within(chips).getAllByRole('button').map((b) => b.textContent)).toEqual(['승인 대기 1', '반려 1', '승인 동문 3']);
    expect(within(list()).getByText('최민지')).toBeTruthy();
    expect(within(list()).getByText(/minji@example.test/)).toBeTruthy();
    expect(screen.getByRole('button', { name: '최민지 승인' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '최민지 반려' })).toBeTruthy();
  });

  it('세 탭 모두 관리자용 목록 하나로 채우고 동문 명부는 부르지 않는다', async () => {
    const { calls } = stubServer();
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '승인 동문 3' }));
    expect(calls().map((c) => c.url)).toEqual(['/api/admin/applications']);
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

  it('승인 동문에도 가입 이메일과 신청일을 보여 주고, 관리자 여부에 맞는 버튼만 둔다', async () => {
    stubServer();
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '승인 동문 3' }));
    expect(within(list()).getAllByRole('listitem').map((li) => within(li).getByText(/^(박관리|홍길동|이수진)$/).textContent)).toEqual([
      '박관리',
      '홍길동',
      '이수진',
    ]);

    const member = within(list()).getByText('홍길동').closest('li') as HTMLElement;
    expect(within(member).getByText('hong@example.test · 2026. 3. 2. 신청')).toBeTruthy();
    expect(within(member).queryByText('관리자')).toBeNull();
    expect(within(member).getAllByRole('button').map((b) => b.textContent)).toEqual(['승인 취소', '관리자 지정']);

    const otherAdmin = within(list()).getByText('이수진').closest('li') as HTMLElement;
    expect(within(otherAdmin).getByText(/sujin@example.test/)).toBeTruthy();
    expect(within(otherAdmin).getByText('관리자')).toBeTruthy();
    expect(within(otherAdmin).getAllByRole('button').map((b) => b.textContent)).toEqual(['관리자 해제']);

    const self = within(list()).getByText('박관리').closest('li') as HTMLElement;
    expect(within(self).queryAllByRole('button')).toHaveLength(0);
    expect(within(self).getByText('관리자')).toBeTruthy();
    expect(within(self).getByText(/admin@example.test/)).toBeTruthy();
  });

  it('관리자 지정·해제 결과로 버튼을 바꾼다', async () => {
    // 서버처럼 지정·해제가 다음 목록에 반영되게 한다.
    let rows = APPLICATIONS;
    const { calls } = stubServer(
      (url) => {
        const isAdmin = url.endsWith('grant-admin');
        rows = rows.map((r) => (r.id === 'm1' ? { ...r, isAdmin } : r));
        return json(200, { memberId: 'm1', isAdmin });
      },
      () => rows,
    );
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '승인 동문 3' }));

    await userEvent.click(screen.getByRole('button', { name: '홍길동 관리자 지정' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: '홍길동님을 관리자로 지정할까요?' })).getByRole('button', { name: '지정' }));
    await waitFor(() => expect(status()).toBe('홍길동님을 관리자로 지정했습니다'));
    // 관리자가 된 동문은 지정·승인 취소 대신 해제만 보인다.
    expect(screen.queryByRole('button', { name: '홍길동 관리자 지정' })).toBeNull();
    expect(screen.queryByRole('button', { name: '홍길동 승인 취소' })).toBeNull();
    expect(screen.getByRole('button', { name: '홍길동 관리자 해제' })).toBeTruthy();
    expect(calls().some((c) => c.url === '/api/admin/members/m1/grant-admin')).toBe(true);

    await userEvent.click(screen.getByRole('button', { name: '홍길동 관리자 해제' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '해제' }));
    await waitFor(() => expect(status()).toBe('홍길동님의 관리자 권한을 해제했습니다'));
    expect(await screen.findByRole('button', { name: '홍길동 관리자 지정' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '홍길동 관리자 해제' })).toBeNull();
  });

  it('지정 응답을 받으면 목록을 다시 불러오기 전에도 버튼을 바꾼다', async () => {
    let reloads = 0;
    stubFetch((url) => {
      if (url === '/api/admin/applications') {
        reloads += 1;
        // 다시 불러온 목록은 끝나지 않게 해, 화면이 지정 응답만으로 바뀌는지 본다.
        return reloads === 1 ? json(200, APPLICATIONS) : new Promise<Response>(() => {});
      }
      return json(200, { memberId: 'm1', isAdmin: true });
    });
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '승인 동문 3' }));
    await userEvent.click(screen.getByRole('button', { name: '홍길동 관리자 지정' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '지정' }));
    expect(await screen.findByRole('button', { name: '홍길동 관리자 해제' })).toBeTruthy();
    expect(reloads).toBe(2);
  });

  it('승인 취소는 확인 후 요청한다', async () => {
    const { calls } = stubServer(() => json(200, { memberId: 'm1', status: 'pending' }));
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '승인 동문 3' }));
    await userEvent.click(screen.getByRole('button', { name: '홍길동 승인 취소' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '승인 취소' }));
    await waitFor(() => expect(status()).toBe('홍길동님의 승인을 취소했습니다'));
    expect(calls().some((c) => c.url === '/api/admin/members/m1/revoke-approval')).toBe(true);
  });

  it('서버가 거부하면 서버 문구를 알림으로 보여 준다', async () => {
    stubServer(() => json(409, { code: 'conflict', message: '관리자가 아닙니다.' }));
    renderWithSession(<AdminView />, ME.admin, '/admin');
    await userEvent.click(await screen.findByRole('button', { name: '승인 동문 3' }));
    await userEvent.click(screen.getByRole('button', { name: '이수진 관리자 해제' }));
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
