import { describe, expect, it } from 'vitest';
import { createApproveMember } from '../../../../src/application/usecases/admin/approve-member';
import { Conflict, NotFound } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { fixtureDate, makeAdminMember, makeApprovedMember, makeMember } from '../../../support/fixtures';

const admin = { role: 'admin', memberId: 'member-9' } as const;
const now = new Date('2026-02-01T09:00:00.000Z');

function setup() {
  return createInMemoryDependencies({
    members: [makeMember(1), makeMember(2, { status: 'rejected' }), makeApprovedMember(3), makeAdminMember(9)],
    now,
  });
}

describe('가입 승인', () => {
  it('승인을 저장하고 승인 안내 메일을 보낸다', async () => {
    const deps = setup();
    const result = await createApproveMember(deps).execute(admin, { memberId: 'member-1' });
    expect(result).toEqual({ memberId: 'member-1', status: 'approved', approvedAt: now, mailSent: true });
    expect(await deps.members.findById('member-1')).toMatchObject({
      status: 'approved',
      approvedAt: now,
      approvedBy: 'member-9',
    });
    expect(deps.mailer.sent).toHaveLength(1);
    const [mail] = deps.mailer.sent;
    expect(mail?.to).toBe('member1@example.test');
    expect(mail?.text).toContain('회원1');
    expect(mail?.text).toContain('https://app.example.test');
  });

  it('메일 본문에 연락처와 비밀번호가 없다', async () => {
    const deps = setup();
    deps.auth.addAccount({ id: 'member-1', email: 'member1@example.test', password: 'test-password-1' });
    await createApproveMember(deps).execute(admin, { memberId: 'member-1' });
    const text = `${deps.mailer.sent[0]?.subject}\n${deps.mailer.sent[0]?.text}`;
    for (const secret of ['010-0000-0001', 'https://example.test/member1', 'test-password-1', 'member1@example.test']) {
      expect(text).not.toContain(secret);
    }
  });

  it('메일 발송이 실패해도 승인은 유지하고 mailSent는 false', async () => {
    const deps = setup();
    deps.mailer.failWith();
    const result = await createApproveMember(deps).execute(admin, { memberId: 'member-1' });
    expect(result).toEqual({ memberId: 'member-1', status: 'approved', approvedAt: now, mailSent: false });
    expect((await deps.members.findById('member-1'))?.status).toBe('approved');
  });

  it('반려한 신청도 승인할 수 있다', async () => {
    const deps = setup();
    expect(await createApproveMember(deps).execute(admin, { memberId: 'member-2' })).toMatchObject({
      status: 'approved',
    });
  });

  it('이미 승인된 회원은 Conflict이고 메일을 보내지 않는다', async () => {
    const deps = setup();
    await expect(createApproveMember(deps).execute(admin, { memberId: 'member-3' })).rejects.toBeInstanceOf(Conflict);
    expect((await deps.members.findById('member-3'))?.approvedAt).toEqual(fixtureDate);
    expect(deps.mailer.sent).toEqual([]);
  });

  it('없는 회원은 NotFound', async () => {
    const deps = setup();
    await expect(createApproveMember(deps).execute(admin, { memberId: 'member-x' })).rejects.toBeInstanceOf(NotFound);
    expect(deps.mailer.sent).toEqual([]);
  });

  it('저장이 실패하면 메일을 보내지 않는다', async () => {
    const deps = setup();
    deps.members.save = async () => {
      throw new Error('저장 실패');
    };
    await expect(createApproveMember(deps).execute(admin, { memberId: 'member-1' })).rejects.toThrow('저장 실패');
    expect(deps.mailer.sent).toEqual([]);
  });
});
