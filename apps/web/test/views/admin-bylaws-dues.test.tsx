import type { AdminCohort, DuesPaymentListResponse, DuesViewResponse } from '@gmep-hej/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminView } from '../../src/views/admin/admin-view';
import { currentMonth, monthOptions } from '../../src/views/admin/dues-payments-panel';
import { json, noContent, stubFetch } from '../fetch-mock';
import { APPLICATIONS } from '../fixtures';
import { ME, renderWithSession } from '../support';

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response> | undefined;

function stubServer(handler: Handler) {
  return stubFetch((url, init) => {
    const res = handler(url, init);
    if (res) return res;
    if (url === '/api/admin/applications') return json(200, APPLICATIONS);
    return json(404, { code: 'not_found', message: '없음' });
  });
}

const status = () => screen.getByRole('status').textContent;

async function openTab(name: string) {
  renderWithSession(<AdminView />, ME.admin, '/admin');
  const tabs = await screen.findByRole('group', { name: '관리 메뉴' });
  await userEvent.click(within(tabs).getByRole('button', { name }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('관리 탭', () => {
  it('기본은 가입 승인 탭이고 다른 탭의 목록은 열 때 요청한다', async () => {
    const { calls } = stubServer(() => undefined);
    renderWithSession(<AdminView />, ME.admin, '/admin');
    const tabs = await screen.findByRole('group', { name: '관리 메뉴' });
    expect(within(tabs).getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['가입 승인', 'true'],
      ['회비 납부', 'false'],
      ['기수 목록', 'false'],
      ['회비 안내', 'false'],
      ['게시물 관리', 'false'],
    ]);
    expect(await screen.findByRole('group', { name: '신청 상태' })).toBeTruthy();
    expect(calls().map((c) => c.url)).toEqual(['/api/admin/applications']);
  });
});

describe('회비 납부 체크', () => {
  const month = currentMonth();
  const list = (paid: boolean): DuesPaymentListResponse => ({
    month,
    members: [
      { memberId: 'm1', name: '홍길동', company: '테스트회사', cohortLabel: 'Hej 1기 (2026)', paid, paidAt: paid ? '2026-12-02T00:00:00.000Z' : null },
      { memberId: 'm2', name: '이수진', company: null, cohortLabel: 'Hej 2기 (2027)', paid: false, paidAt: null },
    ],
    rate: { month, memberCount: 2, paidCount: paid ? 1 : 0, percent: paid ? 50 : 0 },
  });

  it('월 선택지는 다음 달부터 11개월 전까지다', () => {
    expect(monthOptions('2026-12')).toEqual([
      '2027-01', '2026-12', '2026-11', '2026-10', '2026-09', '2026-08', '2026-07',
      '2026-06', '2026-05', '2026-04', '2026-03', '2026-02', '2026-01',
    ]);
    expect(currentMonth(new Date('2026-11-30T15:30:00.000Z'))).toBe('2026-12');
  });

  it('이번 달 목록을 보여 주고, 체크하면 납부로 표시하고 납부율을 바꾼다', async () => {
    const { calls } = stubServer((url, init) => {
      if (url.startsWith('/api/admin/dues/payments?')) return json(200, list(false));
      if (init?.method === 'PUT') return json(200, { month, memberId: 'm1', paid: true, paidAt: '2026-12-14T00:00:00.000Z' });
      return undefined;
    });
    await openTab('회비 납부');
    const box = await screen.findByRole('checkbox', { name: new RegExp(`^홍길동 .+ 회비 납부$`) });
    expect((box as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText(/납부율 0% · 승인된 동문 2명 중 0명 납부/)).toBeTruthy();

    await userEvent.click(box);
    await waitFor(() => expect((box as HTMLInputElement).checked).toBe(true));
    expect(screen.getByText(/납부율 50% · 승인된 동문 2명 중 1명 납부/)).toBeTruthy();
    expect(calls().find((c) => c.method === 'PUT')).toMatchObject({
      url: `/api/admin/dues/payments/${month}/m1`,
      body: { paid: true },
    });
    expect(calls()[1]?.url).toBe(`/api/admin/dues/payments?month=${month}`);
  });

  it('해제가 실패하면 체크를 되돌리고 서버 문구를 알린다', async () => {
    stubServer((url, init) => {
      if (url.startsWith('/api/admin/dues/payments?')) return json(200, list(true));
      if (init?.method === 'PUT') return json(500, { code: 'internal', message: 'x' });
      return undefined;
    });
    await openTab('회비 납부');
    const box = await screen.findByRole('checkbox', { name: new RegExp(`^홍길동 .+ 회비 납부$`) });
    await userEvent.click(box);
    await waitFor(() => expect(status()).toBe('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'));
    expect((box as HTMLInputElement).checked).toBe(true);
  });

  it('월을 바꾸면 그 달 목록을 요청하고, 검색어로 거른다', async () => {
    const { calls } = stubServer((url) => {
      if (url.startsWith('/api/admin/dues/payments?')) {
        const m = new URL(url, 'https://app.example.test').searchParams.get('month')!;
        return json(200, { ...list(false), month: m, rate: { ...list(false).rate, month: m } });
      }
      return undefined;
    });
    await openTab('회비 납부');
    await screen.findByRole('checkbox', { name: new RegExp('^홍길동') });
    const previous = monthOptions(month)[2]!;
    await userEvent.selectOptions(screen.getByRole('combobox', { name: '회비 월' }), previous);
    await waitFor(() => expect(calls().some((c) => c.url === `/api/admin/dues/payments?month=${previous}`)).toBe(true));
    await screen.findByRole('list', { name: new RegExp('회비 납부$') });

    await userEvent.type(screen.getByRole('searchbox', { name: '승인된 동문 검색' }), '이수');
    expect(screen.queryByRole('checkbox', { name: new RegExp('^홍길동') })).toBeNull();
    expect(screen.getByRole('checkbox', { name: new RegExp('^이수진') })).toBeTruthy();
  });
});

describe('기수 목록 관리', () => {
  const cohorts: AdminCohort[] = [
    { id: 'c1', label: 'Hej 1기 (2026)', sortOrder: 1, memberCount: 3, approvedCount: 2 },
    { id: 'c2', label: 'Hej 2기 (2027)', sortOrder: 2, memberCount: 0, approvedCount: 0 },
  ];

  it('기수별 동문 수를 보여 주고 새 기수를 추가한다', async () => {
    const { calls } = stubServer((url, init) => {
      if (url === '/api/admin/cohorts' && init?.method === 'POST')
        return json(201, { id: 'c3', label: 'Hej 3기 (2028)', sortOrder: 3, memberCount: 0, approvedCount: 0 });
      if (url === '/api/admin/cohorts') return json(200, cohorts);
      return undefined;
    });
    await openTab('기수 목록');
    const items = await screen.findByRole('list', { name: '기수' });
    expect(within(items).getByText('동문 2명 · 신청 1명')).toBeTruthy();

    await userEvent.type(screen.getByRole('textbox', { name: '새 기수' }), 'Hej 3기 (2028)');
    await userEvent.click(screen.getByRole('button', { name: '추가' }));
    await waitFor(() => expect(status()).toBe('기수 목록을 저장했습니다'));
    expect(within(items).getByText('Hej 3기 (2028)')).toBeTruthy();
    expect(calls().find((c) => c.method === 'POST')?.body).toEqual({ label: 'Hej 3기 (2028)' });
    expect((screen.getByRole('textbox', { name: '새 기수' }) as HTMLInputElement).value).toBe('');
  });

  it('이미 있는 이름은 요청하지 않고 알린다', async () => {
    const { calls } = stubServer((url) => (url === '/api/admin/cohorts' ? json(200, cohorts) : undefined));
    await openTab('기수 목록');
    await screen.findByRole('list', { name: '기수' });
    await userEvent.type(screen.getByRole('textbox', { name: '새 기수' }), 'hej 1기 (2026)');
    await userEvent.click(screen.getByRole('button', { name: '추가' }));
    expect(status()).toBe('이미 있는 기수입니다');
    expect(calls().some((c) => c.method === 'POST')).toBe(false);
  });

  it('삭제는 확인 후 요청하고 목록에서 뺀다', async () => {
    const { calls } = stubServer((url, init) => {
      if (init?.method === 'DELETE') return noContent();
      if (url === '/api/admin/cohorts') return json(200, cohorts);
      return undefined;
    });
    await openTab('기수 목록');
    await userEvent.click(await screen.findByRole('button', { name: 'Hej 2기 (2027) 삭제' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: '기수를 목록에서 뺄까요?' })).getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(status()).toBe('기수 목록을 저장했습니다'));
    expect(screen.queryByText('Hej 2기 (2027)')).toBeNull();
    expect(calls().find((c) => c.method === 'DELETE')?.url).toBe('/api/admin/cohorts/c2');
  });

  it('회원이 쓰는 기수를 삭제하려 하면 서버 문구를 알리고 목록에 남긴다', async () => {
    stubServer((url, init) => {
      if (init?.method === 'DELETE') return json(409, { code: 'conflict', message: '이 기수로 가입한 회원이 있어 삭제할 수 없습니다.' });
      if (url === '/api/admin/cohorts') return json(200, cohorts);
      return undefined;
    });
    await openTab('기수 목록');
    await userEvent.click(await screen.findByRole('button', { name: 'Hej 1기 (2026) 삭제' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(status()).toBe('이 기수로 가입한 회원이 있어 삭제할 수 없습니다.'));
    expect(screen.getByText('Hej 1기 (2026)')).toBeTruthy();
  });

  it('위로 버튼은 바뀐 순서 전체를 보낸다', async () => {
    const { calls } = stubServer((url, init) => {
      if (url === '/api/admin/cohorts/order') return json(200, [cohorts[1], cohorts[0]]);
      if (url === '/api/admin/cohorts' && init?.method === 'GET') return json(200, cohorts);
      return undefined;
    });
    await openTab('기수 목록');
    expect((await screen.findByRole('button', { name: 'Hej 1기 (2026) 위로' })).hasAttribute('disabled')).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Hej 2기 (2027) 위로' }));
    await waitFor(() => expect(status()).toBe('기수 목록을 저장했습니다'));
    expect(calls().find((c) => c.method === 'PUT')?.body).toEqual({ cohortIds: ['c2', 'c1'] });
    const labels = within(screen.getByRole('list', { name: '기수' })).getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent);
    expect(labels).toEqual(['Hej 2기 (2027)', 'Hej 1기 (2026)']);
  });

  it('이름을 바꾼다', async () => {
    const { calls } = stubServer((url, init) => {
      if (init?.method === 'PATCH') return json(200, { ...cohorts[1], label: 'Hej 2기' });
      if (url === '/api/admin/cohorts') return json(200, cohorts);
      return undefined;
    });
    await openTab('기수 목록');
    await userEvent.click(await screen.findByRole('button', { name: 'Hej 2기 (2027) 이름 변경' }));
    const dialog = screen.getByRole('dialog', { name: '기수 이름 변경' });
    const input = within(dialog).getByRole('textbox', { name: '기수 이름*' });
    await userEvent.clear(input);
    await userEvent.type(input, 'Hej 2기');
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    await waitFor(() => expect(status()).toBe('기수 목록을 저장했습니다'));
    expect(calls().find((c) => c.method === 'PATCH')).toMatchObject({ url: '/api/admin/cohorts/c2', body: { label: 'Hej 2기' } });
    expect(screen.getByText('Hej 2기')).toBeTruthy();
  });
});

describe('회비 안내 설정', () => {
  const dues: DuesViewResponse = {
    month: '2026-12',
    settings: {
      monthlyAmountWon: 50_000,
      dueDescription: null,
      bankName: null,
      accountHolder: null,
      accountNumber: null,
      depositorNameRule: null,
      notice: null,
      updatedAt: null,
    },
    hasAccount: false,
    mine: { paid: false, paidAt: null },
    rate: { month: '2026-12', memberCount: 0, paidCount: 0, percent: 0 },
  };

  it('현재 설정으로 채우고, 저장하면 월회비를 정수로 보낸다', async () => {
    const { calls } = stubServer((url, init) => {
      if (url === '/api/dues') return json(200, dues);
      if (init?.method === 'PUT') {
        return json(200, {
          hasAccount: true,
          settings: {
            ...dues.settings,
            monthlyAmountWon: 30_000,
            bankName: '테스트은행',
            accountHolder: '테스트 총무',
            accountNumber: '000-0000-0000',
            updatedAt: '2026-12-14T00:00:00.000Z',
          },
        });
      }
      return undefined;
    });
    await openTab('회비 안내');
    const amount = await screen.findByRole('textbox', { name: '월회비*' });
    expect((amount as HTMLInputElement).value).toBe('50,000원');
    await userEvent.clear(amount);
    await userEvent.type(amount, '30,000원');
    await userEvent.type(screen.getByRole('textbox', { name: '은행' }), '테스트은행');
    await userEvent.type(screen.getByRole('textbox', { name: '예금주' }), '테스트 총무');
    await userEvent.type(screen.getByRole('textbox', { name: '계좌번호' }), '000-0000-0000');
    await userEvent.click(screen.getByRole('button', { name: '회비 안내 저장' }));

    await waitFor(() => expect(status()).toBe('회비 안내를 저장했습니다'));
    expect(calls().find((c) => c.method === 'PUT')).toMatchObject({
      url: '/api/admin/dues/settings',
      body: { monthlyAmountWon: 30_000, bankName: '테스트은행', accountHolder: '테스트 총무', accountNumber: '000-0000-0000' },
    });
    expect((screen.getByRole('textbox', { name: '월회비*' }) as HTMLInputElement).value).toBe('30,000원');
  });

  it('월회비를 숫자로 읽을 수 없거나 계좌 항목이 일부만 있으면 요청하지 않고 칸 아래에 알린다', async () => {
    const { calls } = stubServer((url) => (url === '/api/dues' ? json(200, dues) : undefined));
    await openTab('회비 안내');
    const amount = await screen.findByRole('textbox', { name: '월회비*' });
    await userEvent.clear(amount);
    await userEvent.type(amount, '오만원');
    await userEvent.type(screen.getByRole('textbox', { name: '계좌번호' }), '000-0000');
    await userEvent.click(screen.getByRole('button', { name: '회비 안내 저장' }));
    expect(screen.getByText('월회비는 0원 이상의 정수로 입력해 주세요.')).toBeTruthy();
    expect(screen.getAllByText('계좌를 안내하려면 은행, 예금주, 계좌번호를 모두 입력해 주세요.')).toHaveLength(2);
    expect(calls().some((c) => c.method === 'PUT')).toBe(false);
  });
});
