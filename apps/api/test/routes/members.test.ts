import { errorBodySchema, memberListResponseSchema, memberProfileSchema } from '@gmep-hej/contracts';
import { makeApprovedMember, makeMember, makeMinimalMember } from '@gmep-hej/core/test-support';
import { describe, expect, it } from 'vitest';
import { createTestApi, roleMembers } from '../support';

const contactFields = ['email', 'phone', 'link', 'bio', 'promo'];

describe('GET /api/members', () => {
  it.each(['approved', 'admin'] as const)('%s는 승인 회원만 이름순 카드로 받고 카드에는 연락처가 없다', async (role) => {
    const minimal = makeMinimalMember(10, { name: '가나다', status: 'approved', approvedAt: new Date(), cohortId: 'cohort-2' });
    const rejected = makeMember(11, { status: 'rejected' });
    const t = createTestApi({ members: [minimal, rejected] });

    const res = await t.request(role, 'GET', '/api/members');
    const raw = (await res.json()) as Record<string, unknown>[];
    const cards = memberListResponseSchema.parse(raw);

    expect(res.status).toBe(200);
    expect(cards.map((c) => c.id)).toEqual([minimal.id, roleMembers.approved.id, roleMembers.admin.id]);
    expect(cards[0]).toEqual({
      id: minimal.id,
      name: '가나다',
      cohortId: 'cohort-2',
      cohortLabel: 'Hej 2기 (2027)',
      company: null,
      title: null,
      field: null,
      city: null,
      offer: null,
      photoUrl: null,
    });
    expect(cards[1]).toMatchObject({
      company: roleMembers.approved.company,
      cohortLabel: 'Hej 1기 (2026)',
      photoUrl: expect.stringContaining(roleMembers.approved.photoPath!),
    });
    for (const card of raw) for (const field of contactFields) expect(card).not.toHaveProperty(field);
  });

  it('검색 조건 쿼리는 쓰지 않고 전체 명부를 돌려준다(검색은 web에서 거른다)', async () => {
    const t = createTestApi();

    const res = await t.request('approved', 'GET', '/api/members?q=회원2&cohortId=cohort-2');

    expect(memberListResponseSchema.parse(await res.json())).toHaveLength(2);
  });

  it.each([
    ['anon', 401],
    ['pending', 403],
  ] as const)('%s는 %i이고 본문에 오류 정보만 있다', async (role, status) => {
    const t = createTestApi();

    const res = await t.request(role, 'GET', '/api/members');

    expect(res.status).toBe(status);
    expect(Object.keys(errorBodySchema.parse(await res.json())).sort()).toEqual(['code', 'message']);
  });
});

describe('GET /api/members/:memberId', () => {
  it('승인 동문은 다른 승인 회원의 연락처를 포함한 프로필을 받는다', async () => {
    const t = createTestApi();
    const target = roleMembers.admin;

    const res = await t.request('approved', 'GET', `/api/members/${target.id}`);
    const raw = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(200);
    expect(memberProfileSchema.parse(raw)).toEqual({
      id: target.id,
      name: target.name,
      cohortId: target.cohortId,
      cohortLabel: 'Hej 1기 (2026)',
      company: target.company,
      title: target.title,
      field: target.field,
      city: target.city,
      offer: target.offer,
      photoUrl: expect.stringContaining(target.photoPath!),
      email: target.email,
      phone: target.phone,
      link: target.link,
      bio: target.bio,
      promo: target.promo,
    });
    for (const hidden of ['status', 'isAdmin', 'photoPath', 'consentAt', 'approvedBy']) expect(raw).not.toHaveProperty(hidden);
  });

  it('값이 없는 선택 항목은 null로 내보낸다', async () => {
    const minimal = makeMinimalMember(10, { status: 'approved', approvedAt: new Date() });
    const t = createTestApi({ members: [minimal] });

    const res = await t.request('admin', 'GET', `/api/members/${minimal.id}`);

    expect(memberProfileSchema.parse(await res.json())).toMatchObject({
      company: null,
      phone: null,
      link: null,
      bio: null,
      promo: null,
      photoUrl: null,
    });
  });

  it.each([
    ['승인 대기 회원', roleMembers.pending.id],
    ['반려 회원', 'member-11'],
    ['없는 회원', 'member-404'],
  ])('%s은 존재 여부를 알리지 않고 404', async (_, memberId) => {
    const t = createTestApi({ members: [makeMember(11, { status: 'rejected' })] });

    const res = await t.request('approved', 'GET', `/api/members/${memberId}`);

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ code: 'not_found', message: '동문을 찾을 수 없습니다.' });
  });

  it.each([
    ['anon', 401],
    ['pending', 403],
  ] as const)('%s는 대상이 있어도 %i', async (role, status) => {
    const t = createTestApi({ members: [makeApprovedMember(12)] });

    const res = await t.request(role, 'GET', '/api/members/member-12');

    expect(res.status).toBe(status);
    expect(Object.keys(errorBodySchema.parse(await res.json())).sort()).toEqual(['code', 'message']);
  });
});
