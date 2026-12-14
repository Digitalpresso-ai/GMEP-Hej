import { describe, expect, it } from 'vitest';
import { createListCoupInterested } from '../../../../src/application/usecases/news-coup/list-coup-interested';
import { createSetCoupInterest } from '../../../../src/application/usecases/news-coup/set-coup-interest';
import { Conflict, Forbidden, NotFound } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMinimalMember } from '../../../support/fixtures';
import { makeCoupAchievement, makeCoupInterest, makeCoupOpportunity } from '../../../support/news-coup/fixtures';

const author = { role: 'approved', memberId: 'member-1' } as const;
const other = { role: 'approved', memberId: 'member-2' } as const;
const admin = { role: 'admin', memberId: 'member-3' } as const;
const now = new Date('2026-04-10T00:00:00.000Z');

function seeded() {
  return createInMemoryDependencies({
    members: [
      makeApprovedMember(1),
      makeApprovedMember(2),
      makeAdminMember(3),
      makeMinimalMember(4, { status: 'approved', approvedAt: now }),
    ],
    now,
  });
}

describe('관심 표시 전환', () => {
  it('표시하고 다시 표시해도 한 번만 세며, 취소하면 사라진다', async () => {
    const deps = seeded();
    await deps.coups.save(makeCoupOpportunity(1));
    const set = createSetCoupInterest(deps);

    expect(await set.execute(other, { coupId: 'coup-1', interested: true })).toEqual({ interested: true, interestCount: 1 });
    expect(await set.execute(other, { coupId: 'coup-1', interested: true })).toEqual({ interested: true, interestCount: 1 });
    expect(deps.coupInterests.all()).toEqual([{ coupId: 'coup-1', memberId: 'member-2', createdAt: now }]);
    expect(await set.execute(other, { coupId: 'coup-1', interested: false })).toEqual({ interested: false, interestCount: 0 });
  });

  it('본인 글, 모집 중이 아닌 기회, 성과 글에는 표시할 수 없다', async () => {
    const deps = seeded();
    await deps.coups.save(makeCoupOpportunity(1));
    await deps.coups.save(makeCoupOpportunity(2, { recruitStatus: 'formed' }));
    await deps.coups.save(makeCoupAchievement(3));
    const set = createSetCoupInterest(deps);
    await expect(set.execute(author, { coupId: 'coup-1', interested: true })).rejects.toBeInstanceOf(Conflict);
    await expect(set.execute(other, { coupId: 'coup-2', interested: true })).rejects.toBeInstanceOf(Conflict);
    await expect(set.execute(other, { coupId: 'coup-3', interested: true })).rejects.toBeInstanceOf(Conflict);
    expect(deps.coupInterests.all()).toEqual([]);
  });

  it('모집이 끝난 기회의 관심 표시는 취소할 수 있다', async () => {
    const deps = seeded();
    await deps.coups.save(makeCoupOpportunity(1, { recruitStatus: 'closed' }));
    await deps.coupInterests.add(makeCoupInterest('coup-1', 'member-2'));
    await createSetCoupInterest(deps).execute(other, { coupId: 'coup-1', interested: false });
    expect(deps.coupInterests.all()).toEqual([]);
  });

  it('없거나 숨김 처리된 글은 NotFound', async () => {
    const deps = seeded();
    await deps.coups.save(makeCoupOpportunity(1, { hiddenAt: now }));
    await expect(createSetCoupInterest(deps).execute(other, { coupId: 'coup-1', interested: true })).rejects.toBeInstanceOf(NotFound);
  });
});

describe('관심자 명단', () => {
  it('작성자와 관리자는 먼저 표시한 순으로 이름·회사·직함을 본다. 연락처는 없다', async () => {
    const deps = seeded();
    await deps.coups.save(makeCoupOpportunity(1));
    await deps.coupInterests.add(makeCoupInterest('coup-1', 'member-4', { createdAt: new Date('2026-04-02T00:00:00Z') }));
    await deps.coupInterests.add(makeCoupInterest('coup-1', 'member-2', { createdAt: new Date('2026-04-01T00:00:00Z') }));

    const expected = [
      { memberId: 'member-2', name: '회원2', company: '테스트회사2', title: '대표', interestedAt: new Date('2026-04-01T00:00:00Z') },
      { memberId: 'member-4', name: '회원4', interestedAt: new Date('2026-04-02T00:00:00Z') },
    ];
    expect(await createListCoupInterested(deps).execute(author, { coupId: 'coup-1' })).toEqual(expected);
    expect(await createListCoupInterested(deps).execute(admin, { coupId: 'coup-1' })).toEqual(expected);
  });

  it('작성자가 아닌 승인 동문은 Forbidden, 없는 글은 NotFound', async () => {
    const deps = seeded();
    await deps.coups.save(makeCoupOpportunity(1));
    await expect(createListCoupInterested(deps).execute(other, { coupId: 'coup-1' })).rejects.toBeInstanceOf(Forbidden);
    await expect(createListCoupInterested(deps).execute(admin, { coupId: 'nope' })).rejects.toBeInstanceOf(NotFound);
  });
});
