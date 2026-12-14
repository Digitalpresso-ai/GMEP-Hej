import { describe, expect, it } from 'vitest';
import { createRevokeApproval } from '../../../../src/application/usecases/admin/revoke-approval';
import { Conflict, NotFound } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember } from '../../../support/fixtures';

const admin = { role: 'admin', memberId: 'member-9' } as const;

describe('승인 취소', () => {
  it('승인 회원을 승인 대기로 되돌리고 승인 기록을 지운다', async () => {
    const deps = createInMemoryDependencies({ members: [makeApprovedMember(1)] });
    expect(await createRevokeApproval(deps).execute(admin, { memberId: 'member-1' })).toEqual({
      memberId: 'member-1',
      status: 'pending',
    });
    expect(await deps.members.findById('member-1')).toMatchObject({
      status: 'pending',
      approvedAt: null,
      approvedBy: null,
    });
  });

  it.each([
    ['승인 대기 회원', makeMember(1)],
    ['관리자', makeAdminMember(1)],
  ])('%s은 Conflict', async (_label, member) => {
    const deps = createInMemoryDependencies({ members: [member] });
    await expect(createRevokeApproval(deps).execute(admin, { memberId: 'member-1' })).rejects.toBeInstanceOf(Conflict);
  });

  it('없는 회원은 NotFound', async () => {
    const deps = createInMemoryDependencies();
    await expect(createRevokeApproval(deps).execute(admin, { memberId: 'member-x' })).rejects.toBeInstanceOf(NotFound);
  });
});
