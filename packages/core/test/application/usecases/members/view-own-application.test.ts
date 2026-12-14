import { describe, expect, it } from 'vitest';
import { createViewOwnApplication } from '../../../../src/application/usecases/members/view-own-application';
import { NotFound } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { fixtureDate, makeApprovedMember, makeMember } from '../../../support/fixtures';

describe('내 신청서 조회', () => {
  it('본인 레코드와 상태, 관리자 여부, 가입·승인 시각을 돌려준다', async () => {
    const deps = createInMemoryDependencies({ members: [makeApprovedMember(1)] });
    const result = await createViewOwnApplication(deps).execute({ role: 'approved', memberId: 'member-1' });
    expect(result).toMatchObject({
      id: 'member-1',
      name: '회원1',
      cohortLabel: 'Hej 1기 (2026)',
      email: 'member1@example.test',
      phone: '010-0000-0001',
      status: 'approved',
      isAdmin: false,
      createdAt: fixtureDate,
      approvedAt: fixtureDate,
      photoUrl: 'https://storage.example.test/view/members/member-1/profile.jpg?signed=1',
    });
    expect(result).not.toHaveProperty('photoPath');
    expect(result).not.toHaveProperty('consentAt');
    expect(result).not.toHaveProperty('approvedBy');
  });

  it('반려된 회원은 status rejected이고 사진 조회 주소를 발급하지 않는다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1, { status: 'rejected' })] });
    const result = await createViewOwnApplication(deps).execute({ role: 'pending', memberId: 'member-1' });
    expect(result).toMatchObject({ status: 'rejected', photoUrl: null, approvedAt: null });
    expect(deps.storage.viewRequests).toEqual([]);
  });

  it('회원 행이 없으면 NotFound', async () => {
    const deps = createInMemoryDependencies();
    await expect(
      createViewOwnApplication(deps).execute({ role: 'pending', memberId: 'member-x' }),
    ).rejects.toBeInstanceOf(NotFound);
  });
});
