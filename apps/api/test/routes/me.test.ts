import { meResponseSchema } from '@gmep-hej/contracts';
import { makeMember } from '@gmep-hej/core/test-support';
import { describe, expect, it } from 'vitest';
import { createTestApi, roleMembers } from '../support';

describe('GET /api/me', () => {
  it('비로그인은 role만 받는다', async () => {
    const t = createTestApi();

    const res = await t.request('anon', 'GET', '/api/me');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ role: 'anon' });
  });

  it.each([
    ['pending', 'pending'],
    ['approved', 'approved'],
    ['admin', 'approved'],
  ] as const)('%s는 회원 ID, 회원 상태, 이름을 받고 그 밖의 필드는 받지 않는다', async (role, status) => {
    const t = createTestApi();
    const member = roleMembers[role];

    const res = await t.request(role, 'GET', '/api/me');
    const body = meResponseSchema.parse(await res.json());

    expect(res.status).toBe(200);
    expect(body).toEqual({ role, memberId: member.id, status, name: member.name });
  });

  it('반려된 회원은 role pending, status rejected', async () => {
    const rejected = makeMember(9, { status: 'rejected' });
    const t = createTestApi({ members: [rejected] });

    const res = await t.request({ memberId: rejected.id }, 'GET', '/api/me');

    expect(await res.json()).toEqual({ role: 'pending', memberId: rejected.id, status: 'rejected', name: rejected.name });
  });

  it('무효 세션 쿠키로 요청하면 비로그인 응답과 함께 쿠키를 삭제한다', async () => {
    const t = createTestApi();
    const cookie = t.cookieFor('approved')!;
    await t.deps.auth.deleteAccount(roleMembers.approved.id);

    const res = await t.app.request('/api/me', { headers: { cookie } });

    expect(await res.json()).toEqual({ role: 'anon' });
    expect(res.headers.get('set-cookie')).toMatch(/Max-Age=0/);
  });
});
