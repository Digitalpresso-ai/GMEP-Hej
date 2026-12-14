import { describe, expect, it } from 'vitest';
import { createRejectMember } from '../../../../src/application/usecases/admin/reject-member';
import { Conflict, NotFound } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeApprovedMember, makeMember } from '../../../support/fixtures';

const admin = { role: 'admin', memberId: 'member-9' } as const;

describe('가입 반려', () => {
  it('승인 대기 신청을 반려한다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1)] });
    expect(await createRejectMember(deps).execute(admin, { memberId: 'member-1' })).toEqual({
      memberId: 'member-1',
      status: 'rejected',
    });
    expect((await deps.members.findById('member-1'))?.status).toBe('rejected');
  });

  it.each([
    ['승인 회원', makeApprovedMember(1)],
    ['이미 반려한 신청', makeMember(1, { status: 'rejected' })],
  ])('%s은 Conflict', async (_label, member) => {
    const deps = createInMemoryDependencies({ members: [member] });
    await expect(createRejectMember(deps).execute(admin, { memberId: 'member-1' })).rejects.toBeInstanceOf(Conflict);
  });

  it('없는 회원은 NotFound', async () => {
    const deps = createInMemoryDependencies();
    await expect(createRejectMember(deps).execute(admin, { memberId: 'member-x' })).rejects.toBeInstanceOf(NotFound);
  });
});
