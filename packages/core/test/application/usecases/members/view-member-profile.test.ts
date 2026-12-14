import { describe, expect, it } from 'vitest';
import { createViewMemberProfile } from '../../../../src/application/usecases/members/view-member-profile';
import { NotFound } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeApprovedMember, makeMember } from '../../../support/fixtures';

const viewer = { role: 'approved', memberId: 'member-1' } as const;

function setup() {
  return createInMemoryDependencies({
    members: [makeApprovedMember(1), makeMember(2), makeMember(3, { status: 'rejected' })],
  });
}

describe('프로필 상세', () => {
  it('승인 회원의 카드 필드와 연락처·소개를 돌려준다', async () => {
    const result = await createViewMemberProfile(setup()).execute(viewer, { memberId: 'member-1' });
    expect(result).toEqual({
      id: 'member-1',
      name: '회원1',
      cohortId: 'cohort-1',
      cohortLabel: 'Hej 1기 (2026)',
      company: '테스트회사1',
      title: '대표',
      field: '제조',
      city: '서울',
      offer: '회원1의 협업 역량',
      email: 'member1@example.test',
      phone: '010-0000-0001',
      link: 'https://example.test/member1',
      bio: '회원1의 한 줄 소개',
      promo: '테스트회사1의 제품 소개',
      photoUrl: 'https://storage.example.test/view/members/member-1/profile.jpg?signed=1',
    });
    expect(result).not.toHaveProperty('photoPath');
    expect(result).not.toHaveProperty('status');
  });

  it.each(['member-2', 'member-3', 'member-x'])('승인되지 않았거나 없는 회원 %s는 NotFound', async (memberId) => {
    const deps = setup();
    await expect(createViewMemberProfile(deps).execute(viewer, { memberId })).rejects.toBeInstanceOf(NotFound);
    expect(deps.storage.viewRequests).toEqual([]);
  });
});
