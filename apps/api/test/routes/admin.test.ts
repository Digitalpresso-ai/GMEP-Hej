import {
  adminFlagChangeResponseSchema,
  applicationListResponseSchema,
  approveMemberResponseSchema,
  errorBodySchema,
  memberStatusChangeResponseSchema,
  pendingCountResponseSchema,
} from '@gmep-hej/contracts';
import { fixtureDate, makeAdminMember, makeApprovedMember, makeMember, makeMinimalMember } from '@gmep-hej/core/test-support';
import { describe, expect, it, vi } from 'vitest';
import type { HttpMethod } from '../../src/routes/registrar';
import { createTestApi, roleMembers } from '../support';

const later = new Date('2026-02-01T00:00:00.000Z');
const minimalApplicant = makeMinimalMember(10, { name: '가입신청자', cohortId: 'cohort-2', createdAt: later });
const rejectedApplicant = makeMember(11, { status: 'rejected' });

const adminOnlyRoutes: readonly [HttpMethod, string][] = [
  ['GET', '/api/admin/applications'],
  ['GET', '/api/admin/applications/pending-count'],
  ['POST', `/api/admin/members/${roleMembers.pending.id}/approve`],
  ['POST', `/api/admin/members/${roleMembers.pending.id}/reject`],
  ['POST', `/api/admin/members/${roleMembers.approved.id}/revoke-approval`],
  ['POST', `/api/admin/members/${roleMembers.approved.id}/grant-admin`],
  ['POST', `/api/admin/members/${roleMembers.admin.id}/revoke-admin`],
];

describe('관리자 라우트 공통', () => {
  it.each(adminOnlyRoutes)('%s %s: 비로그인 401, 승인 대기·승인 동문 403이고 회원을 바꾸지 않는다', async (method, path) => {
    for (const [role, status] of [
      ['anon', 401],
      ['pending', 403],
      ['approved', 403],
    ] as const) {
      const t = createTestApi();
      const before = await t.deps.members.listApplications();

      const res = await t.request(role, method, path);

      expect(res.status, role).toBe(status);
      expect(Object.keys(errorBodySchema.parse(await res.json())).sort()).toEqual(['code', 'message']);
      expect(await t.deps.members.listApplications()).toEqual(before);
      expect(t.deps.mailer.sent).toEqual([]);
    }
  });
});

describe('GET /api/admin/applications', () => {
  it('승인 대기·반려 신청 뒤에 승인 동문을 가입 순으로 돌려주고 연락처는 가입 이메일만 넣는다', async () => {
    const t = createTestApi({ members: [minimalApplicant, rejectedApplicant] });

    const res = await t.request('admin', 'GET', '/api/admin/applications');
    const raw = (await res.json()) as Record<string, unknown>[];
    const items = applicationListResponseSchema.parse(raw);

    expect(res.status).toBe(200);
    expect(items.map((i) => [i.id, i.status, i.isAdmin])).toEqual([
      [roleMembers.pending.id, 'pending', false],
      [rejectedApplicant.id, 'rejected', false],
      [minimalApplicant.id, 'pending', false],
      [roleMembers.approved.id, 'approved', false],
      [roleMembers.admin.id, 'approved', true],
    ]);
    expect(items[0]).toEqual({
      id: roleMembers.pending.id,
      name: roleMembers.pending.name,
      cohortId: 'cohort-1',
      cohortLabel: 'Hej 1기 (2026)',
      company: roleMembers.pending.company,
      title: roleMembers.pending.title,
      email: roleMembers.pending.email,
      status: 'pending',
      isAdmin: false,
      createdAt: fixtureDate.toISOString(),
      approvedAt: null,
    });
    expect(items[2]).toMatchObject({ company: null, title: null, cohortLabel: 'Hej 2기 (2027)', createdAt: later.toISOString() });
    expect(items[4]).toEqual({
      id: roleMembers.admin.id,
      name: roleMembers.admin.name,
      cohortId: 'cohort-1',
      cohortLabel: 'Hej 1기 (2026)',
      company: roleMembers.admin.company,
      title: roleMembers.admin.title,
      email: roleMembers.admin.email,
      status: 'approved',
      isAdmin: true,
      createdAt: fixtureDate.toISOString(),
      approvedAt: fixtureDate.toISOString(),
    });
    for (const item of raw) {
      for (const hidden of ['phone', 'link', 'photoUrl', 'photoPath', 'approvedBy']) expect(item).not.toHaveProperty(hidden);
    }
  });

  it('관리자 지정·해제 결과가 다음 목록의 isAdmin에 반영된다', async () => {
    const t = createTestApi();
    const isAdminOf = async (memberId: string) => {
      const items = applicationListResponseSchema.parse(await (await t.request('admin', 'GET', '/api/admin/applications')).json());
      return items.find((i) => i.id === memberId)?.isAdmin;
    };

    expect(await isAdminOf(roleMembers.approved.id)).toBe(false);
    await t.request('admin', 'POST', `/api/admin/members/${roleMembers.approved.id}/grant-admin`);
    expect(await isAdminOf(roleMembers.approved.id)).toBe(true);
    await t.request('admin', 'POST', `/api/admin/members/${roleMembers.approved.id}/revoke-admin`);
    expect(await isAdminOf(roleMembers.approved.id)).toBe(false);
  });
});

describe('GET /api/admin/applications/pending-count', () => {
  it('반려를 빼고 승인 대기 신청 수를 돌려준다', async () => {
    const t = createTestApi({ members: [minimalApplicant, rejectedApplicant] });

    const res = await t.request('admin', 'GET', '/api/admin/applications/pending-count');

    expect(pendingCountResponseSchema.parse(await res.json())).toEqual({ pendingCount: 2 });
  });
});

describe('POST /api/admin/members/:memberId/approve', () => {
  it('승인을 저장하고 승인 시각(ISO)과 메일 발송 여부를 돌려준다', async () => {
    const t = createTestApi();
    const target = roleMembers.pending;

    const res = await t.request('admin', 'POST', `/api/admin/members/${target.id}/approve`);

    expect(res.status).toBe(200);
    expect(approveMemberResponseSchema.parse(await res.json())).toEqual({
      memberId: target.id,
      status: 'approved',
      approvedAt: fixtureDate.toISOString(),
      mailSent: true,
    });
    expect(t.deps.mailer.sent.map((m) => m.to)).toEqual([target.email]);
    // 승인된 회원은 다음 요청부터 명부를 본다.
    expect((await t.request('pending', 'GET', '/api/members')).status).toBe(200);
  });

  it('반려 회원도 승인할 수 있다', async () => {
    const t = createTestApi({ members: [rejectedApplicant] });

    const res = await t.request('admin', 'POST', `/api/admin/members/${rejectedApplicant.id}/approve`);

    expect(await res.json()).toMatchObject({ memberId: rejectedApplicant.id, status: 'approved' });
  });

  it('메일 발송이 실패해도 승인은 유지하고 mailSent false', async () => {
    const t = createTestApi();
    t.deps.mailer.failWith();

    const res = await t.request('admin', 'POST', `/api/admin/members/${roleMembers.pending.id}/approve`);

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'approved', mailSent: false });
    expect((await t.deps.members.findById(roleMembers.pending.id))?.status).toBe('approved');
  });

  it('이미 승인된 회원은 409이고 메일을 보내지 않는다', async () => {
    const t = createTestApi();

    const res = await t.request('admin', 'POST', `/api/admin/members/${roleMembers.approved.id}/approve`);

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ code: 'conflict', message: '이미 승인된 회원입니다.' });
    expect(t.deps.mailer.sent).toEqual([]);
  });

  it('없는 회원은 404', async () => {
    const t = createTestApi();

    const res = await t.request('admin', 'POST', '/api/admin/members/member-404/approve');

    expect(res.status).toBe(404);
    expect(errorBodySchema.parse(await res.json()).code).toBe('not_found');
  });

  it('Origin이 없으면 403이고 승인하지 않는다', async () => {
    const t = createTestApi();

    const res = await t.request('admin', 'POST', `/api/admin/members/${roleMembers.pending.id}/approve`, { origin: null });

    expect(res.status).toBe(403);
    expect((await t.deps.members.findById(roleMembers.pending.id))?.status).toBe('pending');
  });
});

describe('POST /api/admin/members/:memberId/reject', () => {
  it('승인 대기를 반려한다', async () => {
    const t = createTestApi();

    const res = await t.request('admin', 'POST', `/api/admin/members/${roleMembers.pending.id}/reject`);

    expect(memberStatusChangeResponseSchema.parse(await res.json())).toEqual({
      memberId: roleMembers.pending.id,
      status: 'rejected',
    });
    expect(await (await t.request('pending', 'GET', '/api/me')).json()).toMatchObject({ role: 'pending', status: 'rejected' });
  });

  it.each([
    ['승인 회원', roleMembers.approved.id],
    ['반려 회원', rejectedApplicant.id],
  ])('%s은 409', async (_, memberId) => {
    const t = createTestApi({ members: [rejectedApplicant] });

    const res = await t.request('admin', 'POST', `/api/admin/members/${memberId}/reject`);

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ code: 'conflict', message: '승인 대기 중인 신청만 반려할 수 있습니다.' });
  });

  it('없는 회원은 404', async () => {
    const t = createTestApi();

    expect((await t.request('admin', 'POST', '/api/admin/members/member-404/reject')).status).toBe(404);
  });
});

describe('POST /api/admin/members/:memberId/revoke-approval', () => {
  it('승인을 취소하면 그 회원은 다음 요청부터 명부를 볼 수 없다', async () => {
    const t = createTestApi();

    const res = await t.request('admin', 'POST', `/api/admin/members/${roleMembers.approved.id}/revoke-approval`);

    expect(await res.json()).toEqual({ memberId: roleMembers.approved.id, status: 'pending' });
    expect((await t.request('approved', 'GET', '/api/members')).status).toBe(403);
  });

  it.each([
    ['관리자', roleMembers.admin.id, '관리자는 관리자 해제 후 승인을 취소할 수 있습니다.'],
    ['승인 대기 회원', roleMembers.pending.id, '승인된 회원만 승인을 취소할 수 있습니다.'],
  ])('%s은 409', async (_, memberId, message) => {
    const t = createTestApi();

    const res = await t.request('admin', 'POST', `/api/admin/members/${memberId}/revoke-approval`);

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ code: 'conflict', message });
  });

  it('없는 회원은 404', async () => {
    const t = createTestApi();

    expect((await t.request('admin', 'POST', '/api/admin/members/member-404/revoke-approval')).status).toBe(404);
  });
});

describe('POST /api/admin/members/:memberId/grant-admin', () => {
  it('승인 회원을 관리자로 지정하면 그 회원은 다음 요청부터 관리자다', async () => {
    const t = createTestApi();

    const res = await t.request('admin', 'POST', `/api/admin/members/${roleMembers.approved.id}/grant-admin`);

    expect(adminFlagChangeResponseSchema.parse(await res.json())).toEqual({ memberId: roleMembers.approved.id, isAdmin: true });
    expect((await t.request('approved', 'GET', '/api/admin/applications')).status).toBe(200);
  });

  it.each([
    ['승인 대기 회원', roleMembers.pending.id, '승인된 회원만 관리자로 지정할 수 있습니다.'],
    ['이미 관리자', roleMembers.admin.id, '이미 관리자입니다.'],
  ])('%s은 409', async (_, memberId, message) => {
    const t = createTestApi();

    const res = await t.request('admin', 'POST', `/api/admin/members/${memberId}/grant-admin`);

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ code: 'conflict', message });
  });

  it('없는 회원은 404', async () => {
    const t = createTestApi();

    expect((await t.request('admin', 'POST', '/api/admin/members/member-404/grant-admin')).status).toBe(404);
  });
});

describe('POST /api/admin/members/:memberId/revoke-admin', () => {
  const otherAdmin = makeAdminMember(12);

  it('다른 관리자의 관리자 권한을 해제한다', async () => {
    const t = createTestApi({ members: [otherAdmin] });

    const res = await t.request('admin', 'POST', `/api/admin/members/${otherAdmin.id}/revoke-admin`);

    expect(await res.json()).toEqual({ memberId: otherAdmin.id, isAdmin: false });
    expect((await t.request({ memberId: otherAdmin.id }, 'GET', '/api/admin/applications')).status).toBe(403);
  });

  it('자기 자신은 해제할 수 없어 409', async () => {
    const t = createTestApi({ members: [otherAdmin] });

    const res = await t.request('admin', 'POST', `/api/admin/members/${roleMembers.admin.id}/revoke-admin`);

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ code: 'conflict', message: '자기 자신의 관리자 권한은 해제할 수 없습니다.' });
  });

  it('마지막 관리자는 해제할 수 없어 409이고 저장하지 않는다', async () => {
    const t = createTestApi({ members: [otherAdmin] });
    vi.spyOn(t.deps.members, 'countAdmins').mockResolvedValue(1);

    const res = await t.request('admin', 'POST', `/api/admin/members/${otherAdmin.id}/revoke-admin`);

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ code: 'conflict', message: '마지막 관리자는 해제할 수 없습니다.' });
    expect((await t.deps.members.findById(otherAdmin.id))?.isAdmin).toBe(true);
  });

  it('관리자가 아닌 회원은 409, 없는 회원은 404', async () => {
    const t = createTestApi({ members: [makeApprovedMember(13)] });

    const notAdmin = await t.request('admin', 'POST', '/api/admin/members/member-13/revoke-admin');
    const missing = await t.request('admin', 'POST', '/api/admin/members/member-404/revoke-admin');

    expect(notAdmin.status).toBe(409);
    expect(missing.status).toBe(404);
  });
});
