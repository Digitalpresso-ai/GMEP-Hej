import { errorBodySchema } from '@gmep-hej/contracts';
import { makeApprovedMember, makeMember } from '@gmep-hej/core/test-support';
import { describe, expect, it, vi } from 'vitest';
import { membersCsvFileName } from '../../src/routes/admin';
import { createTestApi, roleMembers } from '../support';

const path = '/api/admin/members.csv';

describe('GET /api/admin/members.csv', () => {
  it('비로그인 401, 승인 대기·승인 동문 403이고 CSV를 보내지 않는다', async () => {
    for (const [role, status] of [
      ['anon', 401],
      ['pending', 403],
      ['approved', 403],
    ] as const) {
      const t = createTestApi();
      const res = await t.request(role, 'GET', path);
      expect(res.status, role).toBe(status);
      expect(res.headers.get('content-disposition'), role).toBeNull();
      expect(Object.keys(errorBodySchema.parse(await res.json())).sort()).toEqual(['code', 'message']);
    }
  });

  it('승인 동문 CSV를 내려받기 헤더와 함께 보낸다', async () => {
    const t = createTestApi({ members: [makeApprovedMember(5, { company: '=테스트회사' }), makeMember(6)] });
    t.deps.clock.set(new Date('2026-12-13T15:30:00.000Z'));

    const res = await t.request('admin', 'GET', path);
    const bytes = new Uint8Array(await res.clone().arrayBuffer());
    const text = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="gmep-hej-members-2026-12-14.csv"');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);

    const lines = text.replace(/^\uFEFF/, '').split('\r\n');
    expect(lines[0]).toBe('이름,기수,회사,직함,분야,지역,이메일,전화,링크,관리자 여부,가입일,승인일');
    expect(lines.slice(1, -1).map((line) => line.split(',')[0])).toEqual([
      roleMembers.approved.name,
      roleMembers.admin.name,
      '회원5',
    ]);
    expect(text).toContain(",'=테스트회사,");
    expect(text).not.toContain(roleMembers.pending.email);
    expect(text).not.toContain('회원6');
  });

  it('CSV 내용을 서버 로그에 남기지 않는다', async () => {
    const t = createTestApi();
    const log = vi.spyOn(console, 'log');
    const info = vi.spyOn(console, 'info');
    await t.request('admin', 'GET', path);
    expect(t.logged).toEqual([]);
    expect(JSON.stringify([log.mock.calls, info.mock.calls])).not.toContain(roleMembers.approved.email);
    log.mockRestore();
    info.mockRestore();
  });

  it('파일 이름에 날짜를 넣는다', () => {
    expect(membersCsvFileName('2026-01-02')).toBe('gmep-hej-members-2026-01-02.csv');
  });
});
