import { describe, expect, it } from 'vitest';
import { createCountPendingApplications } from '../../../../src/application/usecases/admin/count-pending-applications';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeApprovedMember, makeMember } from '../../../support/fixtures';

describe('승인 대기 건수', () => {
  it('승인 대기만 센다(반려·승인 제외)', async () => {
    const deps = createInMemoryDependencies({
      members: [makeMember(1), makeMember(2), makeMember(3, { status: 'rejected' }), makeApprovedMember(4)],
    });
    expect(await createCountPendingApplications(deps).execute({ role: 'admin', memberId: 'member-9' })).toEqual({
      pendingCount: 2,
    });
  });
});
