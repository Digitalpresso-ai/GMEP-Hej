import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addCohort,
  deleteCohort,
  getBylaws,
  listDuesPayments,
  reorderCohorts,
  reviseBylaws,
  setDuesPayment,
  updateDuesSettings,
} from '../../src/api/bylaws-dues';
import { ApiError } from '../../src/api/client';
import { json, noContent, stubFetch } from '../fetch-mock';

afterEach(() => {
  vi.unstubAllGlobals();
});

const cohort = { id: 'c3', label: 'Hej 3기 (2028)', sortOrder: 3, memberCount: 0, approvedCount: 0 };
const rate = { month: '2026-12', memberCount: 0, paidCount: 0, percent: 0 };

describe('정관·회비·기수 관리 API', () => {
  it('경로와 메서드, 본문을 정해진 대로 보낸다', async () => {
    const { calls } = stubFetch((url, init) => {
      if (init?.method === 'DELETE') return noContent();
      if (url.includes('/dues/payments?')) return json(200, { month: '2026-12', members: [], rate });
      if (url.includes('/dues/payments/')) return json(200, { month: '2026-12', memberId: 'm 1', paid: false, paidAt: null });
      if (url.endsWith('/dues/settings')) {
        return json(200, {
          hasAccount: false,
          settings: {
            monthlyAmountWon: 0,
            dueDescription: null,
            bankName: null,
            accountHolder: null,
            accountNumber: null,
            depositorNameRule: null,
            notice: null,
            updatedAt: null,
          },
        });
      }
      if (url.endsWith('/order')) return json(200, [cohort]);
      return json(201, cohort);
    });
    await listDuesPayments('2026-12');
    await setDuesPayment('2026-12', 'm 1', false);
    await updateDuesSettings({ monthlyAmountWon: 0 });
    await addCohort('Hej 3기 (2028)');
    await reorderCohorts(['c3']);
    await deleteCohort('c3');
    expect(calls().map((c) => [c.method, c.url, c.body])).toEqual([
      ['GET', '/api/admin/dues/payments?month=2026-12', undefined],
      ['PUT', '/api/admin/dues/payments/2026-12/m%201', { paid: false }],
      ['PUT', '/api/admin/dues/settings', { monthlyAmountWon: 0 }],
      ['POST', '/api/admin/cohorts', { label: 'Hej 3기 (2028)' }],
      ['PUT', '/api/admin/cohorts/order', { cohortIds: ['c3'] }],
      ['DELETE', '/api/admin/cohorts/c3', undefined],
    ]);
  });

  it('정관이 없으면 not_found, 동시 개정은 conflict ApiError', async () => {
    stubFetch((_url, init) =>
      init?.method === 'POST'
        ? json(409, { code: 'conflict', message: '다른 관리자가 먼저 정관을 개정했습니다.' })
        : json(404, { code: 'not_found', message: '아직 게시된 정관이 없습니다.' }),
    );
    await expect(getBylaws()).rejects.toMatchObject({ code: 'not_found', status: 404 });
    const error = await reviseBylaws({ text: '본문', baseVersion: 0 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'conflict', status: 409 });
  });
});
