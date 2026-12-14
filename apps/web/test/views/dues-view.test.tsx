import type { DuesViewResponse } from '@gmep-hej/contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DuesView } from '../../src/views/dues/dues-view';
import { json, stubFetch } from '../fetch-mock';
import { ME, renderWithSession } from '../support';

const DUES: DuesViewResponse = {
  month: '2026-12',
  settings: {
    monthlyAmountWon: 50_000,
    dueDescription: '매월 10일까지',
    bankName: '테스트은행',
    accountHolder: '테스트 동문회(총무)',
    accountNumber: '000-0000-0000-00',
    depositorNameRule: '이름+회사',
    notice: null,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  hasAccount: true,
  mine: { paid: false, paidAt: null },
  rate: { month: '2026-12', memberCount: 4, paidCount: 1, percent: 25 },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('회비 화면', () => {
  it('비로그인에게는 접근 안내를 보여 주고 요청하지 않는다', async () => {
    const { fn } = stubFetch(() => json(200, DUES));
    renderWithSession(<DuesView />, ME.anon, '/dues');
    expect(await screen.findByRole('heading', { name: '회비 안내는 승인된 동문에게만 열립니다' })).toBeTruthy();
    expect(fn).not.toHaveBeenCalled();
  });

  it('월회비, 계좌 안내, 이번 달 미납, 납부율을 보여 준다', async () => {
    stubFetch(() => json(200, DUES));
    renderWithSession(<DuesView />, ME.approved, '/dues');
    expect(await screen.findByText('50,000원')).toBeTruthy();
    const terms = [...document.querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);
    expect(terms).toEqual([
      ['은행', '테스트은행'],
      ['계좌번호', '000-0000-0000-00 복사'],
      ['예금주', '테스트 동문회(총무)'],
      ['입금자명', '이름+회사'],
      ['납부일', '매월 10일까지'],
    ]);
    expect(screen.getByText('2026년 12월 회비 미납')).toBeTruthy();
    expect(screen.getByText('2026년 12월 납부율 25%')).toBeTruthy();
    expect(screen.getByText('승인된 동문 4명 중 1명 납부')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: '2026년 12월 납부율' }).getAttribute('aria-valuenow')).toBe('25');
  });

  it('납부했으면 납부 완료를 보여 준다', async () => {
    stubFetch(() => json(200, { ...DUES, mine: { paid: true, paidAt: '2026-12-05T00:00:00.000Z' } }));
    renderWithSession(<DuesView />, ME.approved, '/dues');
    expect(await screen.findByText('2026년 12월 회비 납부 완료')).toBeTruthy();
    expect(screen.getByText('총무가 입금을 확인했습니다. 감사합니다.')).toBeTruthy();
  });

  it('계좌번호 복사 버튼은 계좌번호를 클립보드에 넣는다', async () => {
    stubFetch(() => json(200, DUES));
    renderWithSession(<DuesView />, ME.approved, '/dues');
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await userEvent.click(await screen.findByRole('button', { name: '계좌번호 복사' }));
    expect(writeText).toHaveBeenCalledWith('000-0000-0000-00');
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('계좌번호를 복사했습니다'));
  });

  it('계좌가 없으면 곧 안내 문구를, 관리자에게는 설정 위치를 알려 준다', async () => {
    const noAccount: DuesViewResponse = {
      ...DUES,
      hasAccount: false,
      settings: { ...DUES.settings, bankName: null, accountHolder: null, accountNumber: null },
    };
    stubFetch(() => json(200, noAccount));
    const { unmount } = renderWithSession(<DuesView />, ME.approved, '/dues');
    expect(await screen.findByText('운영진이 입금 계좌를 곧 안내할 예정입니다.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '계좌번호 복사' })).toBeNull();
    unmount();

    renderWithSession(<DuesView />, ME.admin, '/dues');
    expect(
      await screen.findByText('아직 입금 계좌가 없습니다. 관리 화면의 ‘회비 안내’ 탭에서 입력해 주세요.'),
    ).toBeTruthy();
  });
});
