import { describe, expect, it } from 'vitest';
import { createListApplications } from '../../../../src/application/usecases/admin/list-applications';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember, makeMinimalMember } from '../../../support/fixtures';

const admin = { role: 'admin', memberId: 'member-9' } as const;

describe('가입 신청 목록', () => {
  it('승인 대기와 반려 신청을 가입 시각 순서로, 기수 이름과 함께 돌려준다', async () => {
    const deps = createInMemoryDependencies({
      members: [
        makeMember(1, { createdAt: new Date('2026-01-03T00:00:00Z') }),
        makeMinimalMember(2, { status: 'rejected', cohortId: 'cohort-2', createdAt: new Date('2026-01-02T00:00:00Z') }),
        makeApprovedMember(3),
        makeAdminMember(9),
      ],
    });
    expect(await createListApplications(deps).execute(admin)).toEqual([
      {
        id: 'member-2',
        name: '회원2',
        cohortId: 'cohort-2',
        cohortLabel: 'Hej 2기 (2027)',
        email: 'member2@example.test',
        status: 'rejected',
        createdAt: new Date('2026-01-02T00:00:00Z'),
      },
      {
        id: 'member-1',
        name: '회원1',
        cohortId: 'cohort-1',
        cohortLabel: 'Hej 1기 (2026)',
        company: '테스트회사1',
        title: '대표',
        email: 'member1@example.test',
        status: 'pending',
        createdAt: new Date('2026-01-03T00:00:00Z'),
      },
    ]);
  });

  it('전화·링크·소개·사진은 넣지 않는다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1)] });
    const [item] = await createListApplications(deps).execute(admin);
    for (const field of ['phone', 'link', 'bio', 'promo', 'offer', 'photoPath', 'photoUrl']) {
      expect(item).not.toHaveProperty(field);
    }
  });
});
