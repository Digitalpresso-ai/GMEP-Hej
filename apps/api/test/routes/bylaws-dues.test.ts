import {
  adminCohortListResponseSchema,
  adminCohortSchema,
  bylawsResponseSchema,
  bylawsRevisionListResponseSchema,
  duesPaymentListResponseSchema,
  duesViewResponseSchema,
  errorBodySchema,
  setDuesPaymentResponseSchema,
  updateDuesSettingsResponseSchema,
} from '@gmep-hej/contracts';
import {
  fixtureBylawsText,
  makeApprovedMember,
  makeBylawsRevision,
  makeCohort,
  makeDuesPayment,
  makeDuesSettings,
  makeMember,
  fixtureCohorts,
} from '@gmep-hej/core/test-support';
import { describe, expect, it } from 'vitest';
import type { HttpMethod } from '../../src/routes/registrar';
import { createTestApi, roleMembers } from '../support';

// FixedClock 기본값은 2026-01-01T00:00Z(한국 시각 1월 1일 09:00)라 이번 달은 2026-01이다.
const otherApproved = makeApprovedMember(20, { name: '다른동문' });

const approvedUpRoutes: readonly [HttpMethod, string][] = [
  ['GET', '/api/bylaws'],
  ['GET', '/api/bylaws/revisions'],
  ['GET', '/api/dues'],
];

const adminOnlyRoutes: readonly [HttpMethod, string, unknown][] = [
  ['POST', '/api/bylaws/revisions', { text: fixtureBylawsText, baseVersion: 1 }],
  ['PUT', '/api/admin/dues/settings', { monthlyAmountWon: 30_000 }],
  ['GET', '/api/admin/dues/payments?month=2026-01', undefined],
  ['PUT', `/api/admin/dues/payments/2026-01/${roleMembers.approved.id}`, { paid: true }],
  ['GET', '/api/admin/cohorts', undefined],
  ['POST', '/api/admin/cohorts', { label: 'Hej 3기 (2028)' }],
  ['PUT', '/api/admin/cohorts/order', { cohortIds: ['cohort-2', 'cohort-1', 'cohort-3'] }],
  ['PATCH', '/api/admin/cohorts/cohort-2', { label: '새 이름' }],
  ['DELETE', '/api/admin/cohorts/cohort-2', undefined],
];

async function seeded() {
  const t = createTestApi({ members: [otherApproved], cohorts: [...fixtureCohorts, makeCohort(3)] });
  await t.deps.bylaws.add(makeBylawsRevision(1));
  return t;
}

async function errorOf(res: Response) {
  return errorBodySchema.parse(await res.json());
}

describe('정관·회비 라우트 접근', () => {
  it.each(approvedUpRoutes)('%s %s: 비로그인 401, 승인 대기 403, 승인 동문·관리자 200', async (method, path) => {
    for (const [role, status] of [
      ['anon', 401],
      ['pending', 403],
      ['approved', 200],
      ['admin', 200],
    ] as const) {
      const t = await seeded();
      const res = await t.request(role, method, path);
      expect(res.status, role).toBe(status);
      if (status >= 400) expect(Object.keys(await errorOf(res)).sort(), role).toEqual(['code', 'message']);
    }
  });

  it.each(adminOnlyRoutes)('%s %s: 관리자만 허용하고 거부된 요청은 아무것도 바꾸지 않는다', async (method, path, body) => {
    for (const [role, status] of [
      ['anon', 401],
      ['pending', 403],
      ['approved', 403],
    ] as const) {
      const t = await seeded();
      const res = await t.request(role, method, path, { body });
      expect(res.status, role).toBe(status);
      expect(Object.keys(await errorOf(res)).sort(), role).toEqual(['code', 'message']);
      expect(await t.deps.bylaws.listRevisions(), role).toHaveLength(1);
      expect(await t.deps.dues.findSettings(), role).toBeNull();
      expect(t.deps.dues.allPayments(), role).toEqual([]);
      expect((await t.deps.cohorts.list()).map((c) => [c.id, c.label, c.sortOrder]), role).toEqual([
        ['cohort-1', 'Hej 1기 (2026)', 1],
        ['cohort-2', 'Hej 2기 (2027)', 2],
        ['cohort-3', '테스트 3기', 3],
      ]);
    }
    const t = await seeded();
    const res = await t.request('admin', method, path, { body });
    expect(res.status).toBeLessThan(300);
  });
});

describe('정관', () => {
  it('GET /api/bylaws: 최신 판을 장·조 블록과 함께 돌려준다', async () => {
    const t = await seeded();
    await t.deps.bylaws.add(makeBylawsRevision(2, { text: fixtureBylawsText, revisionNote: undefined }));
    const res = await t.request('approved', 'GET', '/api/bylaws');
    const raw = (await res.json()) as Record<string, unknown>;
    const body = bylawsResponseSchema.parse(raw);
    expect(body).toMatchObject({ version: 2, text: fixtureBylawsText, revisionNote: null, articleCount: 3 });
    expect(body.blocks.map((b) => b.type)).toEqual(['chapter', 'article', 'article', 'chapter', 'article', 'chapter', 'paragraph']);
    expect(raw).not.toHaveProperty('revisedBy');
  });

  it('GET /api/bylaws: 판이 없으면 404', async () => {
    const t = createTestApi();
    const res = await t.request('approved', 'GET', '/api/bylaws');
    expect(res.status).toBe(404);
    expect((await errorOf(res)).message).toBe('아직 게시된 정관이 없습니다.');
  });

  it('GET /api/bylaws/revisions: 최신 판부터', async () => {
    const t = await seeded();
    await t.deps.bylaws.add(makeBylawsRevision(2));
    const res = await t.request('approved', 'GET', '/api/bylaws/revisions');
    expect(bylawsRevisionListResponseSchema.parse(await res.json()).map((r) => r.version)).toEqual([2, 1]);
  });

  it('POST /api/bylaws/revisions: 다음 판을 만들고 201로 돌려준다', async () => {
    const t = await seeded();
    const res = await t.request('admin', 'POST', '/api/bylaws/revisions', {
      body: { text: fixtureBylawsText, revisionNote: '2026.12.14 개정', baseVersion: 1 },
    });
    expect(res.status).toBe(201);
    expect(bylawsResponseSchema.parse(await res.json())).toMatchObject({ version: 2, revisionNote: '2026.12.14 개정' });
    expect((await t.deps.bylaws.listRevisions()).map((r) => [r.version, r.revisedBy])).toEqual([
      [2, roleMembers.admin.id],
      [1, 'member-3'],
    ]);
  });

  it('POST /api/bylaws/revisions: 빈 본문, 상한 초과, 판 번호 누락은 422', async () => {
    const t = await seeded();
    for (const body of [{ text: ' ', baseVersion: 1 }, { text: 'a'.repeat(50_001), baseVersion: 1 }, { text: '본문' }]) {
      const res = await t.request('admin', 'POST', '/api/bylaws/revisions', { body });
      expect(res.status).toBe(422);
      expect((await errorOf(res)).fields).toBeDefined();
    }
    expect(await t.deps.bylaws.listRevisions()).toHaveLength(1);
  });

  it('POST /api/bylaws/revisions: 두 관리자가 같은 판에서 개정하면 한쪽만 성공하고 다른 쪽은 409', async () => {
    const t = createTestApi({ members: [makeApprovedMember(21, { isAdmin: true })] });
    await t.deps.bylaws.add(makeBylawsRevision(1));
    const [first, second] = await Promise.all([
      t.request('admin', 'POST', '/api/bylaws/revisions', { body: { text: '관리자 A', baseVersion: 1 } }),
      t.request({ memberId: 'member-21' }, 'POST', '/api/bylaws/revisions', { body: { text: '관리자 B', baseVersion: 1 } }),
    ]);
    expect([first!.status, second!.status].sort()).toEqual([201, 409]);
    const loser = first!.status === 409 ? first! : second!;
    expect((await errorOf(loser)).code).toBe('conflict');
    expect((await t.deps.bylaws.listRevisions()).map((r) => r.version)).toEqual([2, 1]);
  });

  it('POST /api/bylaws/revisions: 이미 개정된 판을 기준으로 보내면 409', async () => {
    const t = await seeded();
    await t.deps.bylaws.add(makeBylawsRevision(2));
    const res = await t.request('admin', 'POST', '/api/bylaws/revisions', { body: { text: '늦은 개정', baseVersion: 1 } });
    expect(res.status).toBe(409);
    expect((await t.deps.bylaws.findLatest())?.version).toBe(2);
  });
});

describe('회비', () => {
  it('GET /api/dues: 설정, 본인 납부 여부, 납부율만 돌려주고 다른 회원 정보는 없다', async () => {
    const t = await seeded();
    await t.deps.dues.saveSettings(makeDuesSettings({ updatedBy: roleMembers.admin.id }));
    await t.deps.dues.markPaid(makeDuesPayment(20, { memberId: otherApproved.id }));
    await t.deps.dues.markPaid(makeDuesPayment(3, { memberId: roleMembers.admin.id, id: 'dues-admin' }));

    const res = await t.request('approved', 'GET', '/api/dues');
    const text = await res.text();
    const body = duesViewResponseSchema.parse(JSON.parse(text));
    expect(body).toEqual({
      month: '2026-01',
      settings: {
        monthlyAmountWon: 50_000,
        dueDescription: '매월 10일까지',
        bankName: '테스트은행',
        accountHolder: '테스트 동문회(총무)',
        accountNumber: '000-0000-0000-00',
        depositorNameRule: '이름+회사',
        notice: '신규 가입자는 승인 후 한 달 안에 납부',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      hasAccount: true,
      mine: { paid: false, paidAt: null },
      rate: { month: '2026-01', memberCount: 3, paidCount: 2, percent: 67 },
    });
    for (const value of [otherApproved.id, otherApproved.name, roleMembers.admin.id, roleMembers.admin.name, 'dues-admin']) {
      expect(text).not.toContain(value);
    }
  });

  it('GET /api/dues: 설정이 없으면 기본 월회비와 계좌 없음', async () => {
    const t = await seeded();
    const body = duesViewResponseSchema.parse(await (await t.request('admin', 'GET', '/api/dues')).json());
    expect(body.settings).toMatchObject({ monthlyAmountWon: 50_000, bankName: null, accountNumber: null, updatedAt: null });
    expect(body.hasAccount).toBe(false);
  });

  it('PUT /api/admin/dues/settings: 저장한 설정을 돌려주고 빈 칸은 지운다', async () => {
    const t = await seeded();
    const res = await t.request('admin', 'PUT', '/api/admin/dues/settings', {
      body: { monthlyAmountWon: 30_000, bankName: '테스트은행', accountHolder: '테스트 총무', accountNumber: '000-00', notice: '' },
    });
    expect(res.status).toBe(200);
    const body = updateDuesSettingsResponseSchema.parse(await res.json());
    expect(body.hasAccount).toBe(true);
    expect(body.settings).toMatchObject({ monthlyAmountWon: 30_000, notice: null, accountNumber: '000-00' });
    expect(await t.deps.dues.findSettings()).toMatchObject({ monthlyAmountWon: 30_000, updatedBy: roleMembers.admin.id });
  });

  it('PUT /api/admin/dues/settings: 월회비가 정수가 아니거나 계좌 항목이 일부만 있으면 422', async () => {
    const t = await seeded();
    for (const body of [{ monthlyAmountWon: '50,000원' }, { monthlyAmountWon: -1 }, { monthlyAmountWon: 1, accountNumber: '000' }]) {
      const res = await t.request('admin', 'PUT', '/api/admin/dues/settings', { body });
      expect(res.status, JSON.stringify(body)).toBe(422);
    }
    expect(await t.deps.dues.findSettings()).toBeNull();
  });

  it('GET /api/admin/dues/payments: 승인 동문별 납부 여부와 납부율. 월을 생략하면 이번 달', async () => {
    const t = await seeded();
    await t.deps.dues.markPaid(makeDuesPayment(2, { memberId: roleMembers.approved.id, month: '2025-12' }));
    const res = await t.request('admin', 'GET', '/api/admin/dues/payments?month=2025-12');
    const raw = await res.text();
    const body = duesPaymentListResponseSchema.parse(JSON.parse(raw));
    expect(body.month).toBe('2025-12');
    expect(body.members.map((m) => [m.memberId, m.paid])).toEqual([
      [otherApproved.id, false],
      [roleMembers.approved.id, true],
      [roleMembers.admin.id, false],
    ]);
    expect(body.rate).toEqual({ month: '2025-12', memberCount: 3, paidCount: 1, percent: 33 });
    expect(raw).not.toContain(roleMembers.approved.email);
    expect(raw).not.toContain(roleMembers.approved.phone!);

    const current = duesPaymentListResponseSchema.parse(await (await t.request('admin', 'GET', '/api/admin/dues/payments')).json());
    expect(current.month).toBe('2026-01');
  });

  it('GET /api/admin/dues/payments: 월 형식이 틀리면 422', async () => {
    const t = await seeded();
    const res = await t.request('admin', 'GET', '/api/admin/dues/payments?month=2026-13');
    expect(res.status).toBe(422);
    expect((await errorOf(res)).fields).toEqual({ month: '월 형식(YYYY-MM)을 확인해 주세요.' });
  });

  it('PUT /api/admin/dues/payments/:month/:memberId: 표시와 해제', async () => {
    const t = await seeded();
    const path = `/api/admin/dues/payments/2026-01/${roleMembers.approved.id}`;
    const marked = setDuesPaymentResponseSchema.parse(await (await t.request('admin', 'PUT', path, { body: { paid: true } })).json());
    expect(marked).toEqual({ month: '2026-01', memberId: roleMembers.approved.id, paid: true, paidAt: '2026-01-01T00:00:00.000Z' });
    expect(t.deps.dues.allPayments()).toHaveLength(1);

    const unmarked = setDuesPaymentResponseSchema.parse(await (await t.request('admin', 'PUT', path, { body: { paid: false } })).json());
    expect(unmarked).toMatchObject({ paid: false, paidAt: null });
    expect(t.deps.dues.allPayments()).toEqual([]);
  });

  it('PUT /api/admin/dues/payments/:month/:memberId: 월 형식 422, 없는 회원 404, 승인 대기 회원 409', async () => {
    const t = await seeded();
    expect((await t.request('admin', 'PUT', `/api/admin/dues/payments/2026-1/${roleMembers.approved.id}`, { body: { paid: true } })).status).toBe(422);
    expect((await t.request('admin', 'PUT', `/api/admin/dues/payments/2026-01/${roleMembers.approved.id}`, { body: {} })).status).toBe(422);
    expect((await t.request('admin', 'PUT', '/api/admin/dues/payments/2026-01/member-x', { body: { paid: true } })).status).toBe(404);
    expect((await t.request('admin', 'PUT', `/api/admin/dues/payments/2026-01/${roleMembers.pending.id}`, { body: { paid: true } })).status).toBe(409);
    expect(t.deps.dues.allPayments()).toEqual([]);
  });
});

describe('기수 관리', () => {
  it('GET /api/admin/cohorts: 기수별 회원 수를 함께 돌려준다', async () => {
    const t = await seeded();
    const body = adminCohortListResponseSchema.parse(await (await t.request('admin', 'GET', '/api/admin/cohorts')).json());
    expect(body).toEqual([
      { id: 'cohort-1', label: 'Hej 1기 (2026)', sortOrder: 1, memberCount: 4, approvedCount: 3 },
      { id: 'cohort-2', label: 'Hej 2기 (2027)', sortOrder: 2, memberCount: 0, approvedCount: 0 },
      { id: 'cohort-3', label: '테스트 3기', sortOrder: 3, memberCount: 0, approvedCount: 0 },
    ]);
  });

  it('POST /api/admin/cohorts: 맨 뒤에 추가하고 가입 화면 목록에도 보인다. 같은 이름은 409', async () => {
    const t = await seeded();
    const res = await t.request('admin', 'POST', '/api/admin/cohorts', { body: { label: ' Hej 3기 (2028) ' } });
    expect(res.status).toBe(201);
    expect(adminCohortSchema.parse(await res.json())).toMatchObject({ label: 'Hej 3기 (2028)', sortOrder: 4, memberCount: 0 });
    const publicList = (await (await t.request('anon', 'GET', '/api/cohorts')).json()) as { label: string }[];
    expect(publicList.map((c) => c.label)).toContain('Hej 3기 (2028)');

    const duplicate = await t.request('admin', 'POST', '/api/admin/cohorts', { body: { label: 'Hej 3기 (2028)' } });
    expect(duplicate.status).toBe(409);
    expect((await errorOf(duplicate)).message).toBe('이미 있는 기수입니다.');
    expect((await t.request('admin', 'POST', '/api/admin/cohorts', { body: { label: '' } })).status).toBe(422);
  });

  it('PATCH /api/admin/cohorts/:cohortId: 이름을 바꾼다. 없는 기수는 404', async () => {
    const t = await seeded();
    const res = await t.request('admin', 'PATCH', '/api/admin/cohorts/cohort-1', { body: { label: 'Hej 1기' } });
    expect(adminCohortSchema.parse(await res.json())).toMatchObject({ id: 'cohort-1', label: 'Hej 1기', memberCount: 4 });
    expect((await t.request('admin', 'PATCH', '/api/admin/cohorts/cohort-x', { body: { label: '없음' } })).status).toBe(404);
  });

  it('PUT /api/admin/cohorts/order: 순서를 바꾸고, 목록이 맞지 않으면 409', async () => {
    const t = await seeded();
    const res = await t.request('admin', 'PUT', '/api/admin/cohorts/order', { body: { cohortIds: ['cohort-3', 'cohort-1', 'cohort-2'] } });
    expect(adminCohortListResponseSchema.parse(await res.json()).map((c) => c.id)).toEqual(['cohort-3', 'cohort-1', 'cohort-2']);
    expect((await t.deps.cohorts.list()).map((c) => c.id)).toEqual(['cohort-3', 'cohort-1', 'cohort-2']);
    expect((await t.request('admin', 'PUT', '/api/admin/cohorts/order', { body: { cohortIds: ['cohort-1'] } })).status).toBe(409);
  });

  it('DELETE /api/admin/cohorts/:cohortId: 쓰지 않는 기수는 204, 회원이 쓰는 기수는 409, 없는 기수는 404', async () => {
    const t = createTestApi({ members: [makeMember(30, { cohortId: 'cohort-2' })], cohorts: [...fixtureCohorts, makeCohort(3)] });
    expect((await t.request('admin', 'DELETE', '/api/admin/cohorts/cohort-3')).status).toBe(204);

    const inUse = await t.request('admin', 'DELETE', '/api/admin/cohorts/cohort-2');
    expect(inUse.status).toBe(409);
    expect((await errorOf(inUse)).message).toBe('이 기수로 가입한 회원이 있어 삭제할 수 없습니다.');
    expect(await t.deps.cohorts.findById('cohort-2')).not.toBeNull();

    expect((await t.request('admin', 'DELETE', '/api/admin/cohorts/cohort-3')).status).toBe(404);
  });
});
