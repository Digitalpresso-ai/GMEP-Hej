import { describe, expect, it } from 'vitest';
import { createListDuesPayments } from '../../../../src/application/usecases/bylaws-dues/list-dues-payments';
import { createSetDuesPayment } from '../../../../src/application/usecases/bylaws-dues/set-dues-payment';
import { createUpdateDuesSettings } from '../../../../src/application/usecases/bylaws-dues/update-dues-settings';
import { createViewDues } from '../../../../src/application/usecases/bylaws-dues/view-dues';
import { Conflict, NotFound, Validation } from '../../../../src/domain/errors';
import { makeDuesPayment, makeDuesSettings, makeMinimalDuesSettings } from '../../../support/bylaws-dues';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { fixtureDate, makeAdminMember, makeApprovedMember, makeMember, makeMinimalMember } from '../../../support/fixtures';

/** 회비 화면은 관리자만 본다. member-2의 납부 여부를 보려고 member-2인 관리자를 쓴다. */
const approved = { role: 'admin', memberId: 'member-2' } as const;
const admin = { role: 'admin', memberId: 'member-3' } as const;
// 한국 시각 2026-02-01 08:00. UTC로는 1월이지만 이번 달은 2월이다.
const now = new Date('2026-01-31T23:00:00.000Z');

function setup() {
  return createInMemoryDependencies({
    members: [
      makeMember(1),
      makeApprovedMember(2, { name: '나동문' }),
      makeAdminMember(3, { name: '가관리' }),
      makeMinimalMember(4, { name: '다동문', status: 'approved', approvedAt: fixtureDate, cohortId: 'cohort-2' }),
      makeApprovedMember(5, { name: '라동문' }),
    ],
    now,
  });
}

describe('회비 안내 보기', () => {
  it('설정이 없으면 기본 월회비와 계좌 없음, 납부율 0%를 돌려준다', async () => {
    expect(await createViewDues(setup()).execute(approved)).toEqual({
      month: '2026-02',
      settings: { monthlyAmountWon: 50_000, updatedAt: null },
      hasAccount: false,
      mine: { paid: false, paidAt: null },
      rate: { month: '2026-02', memberCount: 4, paidCount: 0, percent: 0 },
    });
  });

  it('이번 달(서비스 시각대) 본인 납부 여부와 승인 동문 기준 납부율을 돌려준다', async () => {
    const deps = setup();
    await deps.dues.saveSettings(makeDuesSettings());
    await deps.dues.markPaid(makeDuesPayment(2, { month: '2026-02', paidAt: now }));
    await deps.dues.markPaid(makeDuesPayment(3, { month: '2026-02' }));
    // 승인 대기 회원과 다른 달 기록은 세지 않는다.
    await deps.dues.markPaid(makeDuesPayment(1, { month: '2026-02' }));
    await deps.dues.markPaid(makeDuesPayment(4, { month: '2026-01' }));

    const result = await createViewDues(deps).execute(approved);
    expect(result.month).toBe('2026-02');
    expect(result.hasAccount).toBe(true);
    expect(result.mine).toEqual({ paid: true, paidAt: now });
    expect(result.rate).toEqual({ month: '2026-02', memberCount: 4, paidCount: 2, percent: 50 });
    expect(result.settings).toEqual({
      monthlyAmountWon: 50_000,
      dueDescription: '매월 10일까지',
      bankName: '테스트은행',
      accountHolder: '테스트 동문회(총무)',
      accountNumber: '000-0000-0000-00',
      depositorNameRule: '이름+회사',
      notice: '신규 가입자는 승인 후 한 달 안에 납부',
      updatedAt: fixtureDate,
    });
  });

  it('응답에 다른 회원의 ID나 이름이 없다', async () => {
    const deps = setup();
    await deps.dues.markPaid(makeDuesPayment(3, { month: '2026-02' }));
    const text = JSON.stringify(await createViewDues(deps).execute(approved));
    for (const value of ['member-3', '가관리', 'member-4', 'member-5', 'updatedBy']) expect(text).not.toContain(value);
  });

  it('탈퇴한 회원의 기록은 납부율에 넣지 않는다', async () => {
    const deps = setup();
    await deps.dues.markPaid(makeDuesPayment(5, { month: '2026-02' }));
    await deps.members.delete('member-5');
    expect((await createViewDues(deps).execute(approved)).rate).toEqual({
      month: '2026-02',
      memberCount: 3,
      paidCount: 0,
      percent: 0,
    });
    expect(deps.dues.allPayments()).toHaveLength(1);
  });
});

describe('회비 안내 설정 저장', () => {
  it('설정을 덮어쓰고 저장한 관리자와 시각을 기록한다', async () => {
    const deps = setup();
    await deps.dues.saveSettings(makeDuesSettings());
    const result = await createUpdateDuesSettings(deps).execute(admin, { monthlyAmountWon: 30_000, notice: '안내' });
    expect(result).toEqual({ settings: { monthlyAmountWon: 30_000, notice: '안내', updatedAt: now }, hasAccount: false });
    expect(await deps.dues.findSettings()).toEqual(
      makeMinimalDuesSettings({ monthlyAmountWon: 30_000, notice: '안내', updatedAt: now, updatedBy: 'member-3' }),
    );
  });

  it('월회비가 음수이거나 정수가 아니면 Validation이고 저장하지 않는다', async () => {
    const deps = setup();
    for (const monthlyAmountWon of [-1, 1.5, Number.NaN]) {
      await expect(createUpdateDuesSettings(deps).execute(admin, { monthlyAmountWon })).rejects.toBeInstanceOf(Validation);
    }
    expect(await deps.dues.findSettings()).toBeNull();
  });
});

describe('월별 납부 현황', () => {
  it('승인 동문을 이름순으로, 각자의 납부 여부와 납부율을 돌려준다', async () => {
    const deps = setup();
    await deps.dues.markPaid(makeDuesPayment(2, { month: '2026-01', paidAt: now }));
    await deps.dues.markPaid(makeDuesPayment(1, { month: '2026-01' }));
    const result = await createListDuesPayments(deps).execute(admin, { month: '2026-01' });
    expect(result.month).toBe('2026-01');
    expect(result.members).toEqual([
      { memberId: 'member-3', name: '가관리', company: '테스트회사3', cohortLabel: 'Hej 1기 (2026)', paid: false, paidAt: null },
      { memberId: 'member-2', name: '나동문', company: '테스트회사2', cohortLabel: 'Hej 1기 (2026)', paid: true, paidAt: now },
      { memberId: 'member-4', name: '다동문', cohortLabel: 'Hej 2기 (2027)', paid: false, paidAt: null },
      { memberId: 'member-5', name: '라동문', company: '테스트회사5', cohortLabel: 'Hej 1기 (2026)', paid: false, paidAt: null },
    ]);
    expect(result.rate).toEqual({ month: '2026-01', memberCount: 4, paidCount: 1, percent: 25 });
  });

  it('월을 생략하면 이번 달', async () => {
    expect((await createListDuesPayments(setup()).execute(admin, {})).month).toBe('2026-02');
  });

  it('연락처는 넣지 않는다', async () => {
    const text = JSON.stringify(await createListDuesPayments(setup()).execute(admin, {}));
    for (const value of ['member2@example.test', '010-0000-0002', 'https://example.test/member2']) {
      expect(text).not.toContain(value);
    }
  });
});

describe('납부 표시와 해제', () => {
  it('표시하면 기록을 남기고, 다시 표시해도 처음 기록을 유지한다', async () => {
    const deps = setup();
    const set = createSetDuesPayment(deps);
    expect(await set.execute(admin, { month: '2026-01', memberId: 'member-2', paid: true })).toEqual({
      month: '2026-01',
      memberId: 'member-2',
      paid: true,
      paidAt: now,
    });
    deps.clock.advance(60_000);
    expect((await set.execute(admin, { month: '2026-01', memberId: 'member-2', paid: true })).paidAt).toEqual(now);
    expect(deps.dues.allPayments()).toEqual([
      { id: 'id-1', month: '2026-01', memberId: 'member-2', paidAt: now, markedBy: 'member-3' },
    ]);
  });

  it('해제하면 그 달 기록만 지운다', async () => {
    const deps = setup();
    await deps.dues.markPaid(makeDuesPayment(2, { id: 'a', month: '2026-01' }));
    await deps.dues.markPaid(makeDuesPayment(2, { id: 'b', month: '2026-02' }));
    expect(await createSetDuesPayment(deps).execute(admin, { month: '2026-01', memberId: 'member-2', paid: false })).toEqual({
      month: '2026-01',
      memberId: 'member-2',
      paid: false,
      paidAt: null,
    });
    expect(deps.dues.allPayments().map((p) => p.id)).toEqual(['b']);
  });

  it('없는 회원은 NotFound, 승인되지 않은 회원은 Conflict이고 기록하지 않는다', async () => {
    const deps = setup();
    const set = createSetDuesPayment(deps);
    await expect(set.execute(admin, { month: '2026-01', memberId: 'member-x', paid: true })).rejects.toBeInstanceOf(NotFound);
    await expect(set.execute(admin, { month: '2026-01', memberId: 'member-1', paid: true })).rejects.toBeInstanceOf(Conflict);
    expect(deps.dues.allPayments()).toEqual([]);
  });
});
