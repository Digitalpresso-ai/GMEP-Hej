import { describe, expect, it } from 'vitest';
import { defaultMonthlyDuesWon, duesPaymentRate, hasDuesAccount } from '../../../src/domain/bylaws-dues/dues';
import { makeDuesPayment, makeDuesSettings, makeMinimalDuesSettings } from '../../support/bylaws-dues/fixtures';

describe('duesPaymentRate', () => {
  const members = ['member-1', 'member-2', 'member-3'];

  it('대상 회원 중 그 달 납부한 수와 반올림한 비율', () => {
    expect(duesPaymentRate('2026-01', members, [makeDuesPayment(1), makeDuesPayment(2)])).toEqual({
      month: '2026-01',
      memberCount: 3,
      paidCount: 2,
      percent: 67,
    });
  });

  it('다른 달, 대상이 아닌 회원, 탈퇴한 회원(memberId null)의 기록은 세지 않는다', () => {
    const payments = [
      makeDuesPayment(1, { month: '2025-12' }),
      makeDuesPayment(4),
      makeDuesPayment(5, { memberId: null }),
      makeDuesPayment(2),
    ];
    expect(duesPaymentRate('2026-01', members, payments)).toMatchObject({ paidCount: 1, percent: 33 });
  });

  it('대상이 없으면 0%', () => {
    expect(duesPaymentRate('2026-01', [], [makeDuesPayment(1)])).toEqual({
      month: '2026-01',
      memberCount: 0,
      paidCount: 0,
      percent: 0,
    });
  });

  it('같은 회원 ID가 겹쳐도 한 명으로 센다', () => {
    expect(duesPaymentRate('2026-01', ['member-1', 'member-1'], [makeDuesPayment(1)])).toMatchObject({
      memberCount: 1,
      paidCount: 1,
      percent: 100,
    });
  });
});

describe('회비 안내', () => {
  it('기본 월회비는 50,000원', () => {
    expect(defaultMonthlyDuesWon).toBe(50000);
  });

  it('계좌번호가 있어야 계좌 안내가 있다', () => {
    expect(hasDuesAccount(makeDuesSettings())).toBe(true);
    expect(hasDuesAccount(makeMinimalDuesSettings())).toBe(false);
    expect(hasDuesAccount(null)).toBe(false);
  });
});
