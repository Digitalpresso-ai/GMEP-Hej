import { describe, expect, it } from 'vitest';
import { createGrantAdmin } from '../../../../src/application/usecases/admin/grant-admin';
import { Conflict, NotFound } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember } from '../../../support/fixtures';

const admin = { role: 'admin', memberId: 'member-9' } as const;

describe('관리자 지정', () => {
  it('승인 회원을 관리자로 지정한다', async () => {
    const deps = createInMemoryDependencies({ members: [makeApprovedMember(1)] });
    expect(await createGrantAdmin(deps).execute(admin, { memberId: 'member-1' })).toEqual({
      memberId: 'member-1',
      isAdmin: true,
    });
    expect((await deps.members.findById('member-1'))?.isAdmin).toBe(true);
  });

  it.each([
    ['승인 대기 회원', makeMember(1)],
    ['반려 회원', makeMember(1, { status: 'rejected' })],
    ['이미 관리자', makeAdminMember(1)],
  ])('%s은 Conflict이고 바꾸지 않는다', async (_label, member) => {
    const deps = createInMemoryDependencies({ members: [member] });
    await expect(createGrantAdmin(deps).execute(admin, { memberId: 'member-1' })).rejects.toBeInstanceOf(Conflict);
    expect((await deps.members.findById('member-1'))?.isAdmin).toBe(member.isAdmin);
  });

  it('없는 회원은 NotFound', async () => {
    const deps = createInMemoryDependencies();
    await expect(createGrantAdmin(deps).execute(admin, { memberId: 'member-x' })).rejects.toBeInstanceOf(NotFound);
  });
});
