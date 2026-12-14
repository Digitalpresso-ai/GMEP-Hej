import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  approveMember,
  getPendingCount,
  grantAdmin,
  listApplications,
  rejectMember,
  revokeAdmin,
  revokeApproval,
} from '../../src/api/admin';
import { json, stubFetch } from '../fetch-mock';
import { APPLICATIONS } from '../fixtures';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('admin API', () => {
  it('신청·승인 동문 목록과 승인 대기 수를 조회한다', async () => {
    const { calls } = stubFetch((url) => (url.endsWith('pending-count') ? json(200, { pendingCount: 3 }) : json(200, APPLICATIONS)));
    await expect(listApplications()).resolves.toEqual(APPLICATIONS);
    await expect(getPendingCount()).resolves.toBe(3);
    expect(calls().map((c) => c.url)).toEqual(['/api/admin/applications', '/api/admin/applications/pending-count']);
  });

  it('회원 상태·관리자 변경은 POST /api/admin/members/:id/동작 으로 보낸다', async () => {
    const { calls } = stubFetch((url) => {
      if (url.endsWith('/approve'))
        return json(200, { memberId: 'a1', status: 'approved', approvedAt: '2026-12-14T09:00:00+09:00', mailSent: false });
      if (url.endsWith('-admin')) return json(200, { memberId: 'a1', isAdmin: url.endsWith('grant-admin') });
      return json(200, { memberId: 'a1', status: url.endsWith('/reject') ? 'rejected' : 'pending' });
    });
    await expect(approveMember('a1')).resolves.toMatchObject({ mailSent: false });
    await expect(rejectMember('a1')).resolves.toMatchObject({ status: 'rejected' });
    await expect(revokeApproval('a1')).resolves.toMatchObject({ status: 'pending' });
    await expect(grantAdmin('a1')).resolves.toMatchObject({ isAdmin: true });
    await expect(revokeAdmin('a1')).resolves.toMatchObject({ isAdmin: false });
    expect(calls().map(({ method, url }) => `${method} ${url}`)).toEqual([
      'POST /api/admin/members/a1/approve',
      'POST /api/admin/members/a1/reject',
      'POST /api/admin/members/a1/revoke-approval',
      'POST /api/admin/members/a1/grant-admin',
      'POST /api/admin/members/a1/revoke-admin',
    ]);
  });
});
