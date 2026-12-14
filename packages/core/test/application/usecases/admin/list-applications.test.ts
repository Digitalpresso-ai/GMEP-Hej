import { describe, expect, it } from 'vitest';
import { createListApplications } from '../../../../src/application/usecases/admin/list-applications';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember, makeMinimalMember } from '../../../support/fixtures';

const admin = { role: 'admin', memberId: 'member-9' } as const;

describe('가입 신청 목록', () => {
  it('승인 대기·반려 신청 뒤에 승인된 회원을, 묶음마다 가입 시각 순서로 기수 이름·관리자 여부와 함께 돌려준다', async () => {
    const deps = createInMemoryDependencies({
      members: [
        makeMember(1, { createdAt: new Date('2026-01-03T00:00:00Z') }),
        makeMinimalMember(2, { status: 'rejected', cohortId: 'cohort-2', createdAt: new Date('2026-01-02T00:00:00Z') }),
        makeApprovedMember(3, {
          createdAt: new Date('2026-01-05T00:00:00Z'),
          approvedAt: new Date('2026-01-06T00:00:00Z'),
        }),
        makeAdminMember(9, {
          createdAt: new Date('2026-01-01T00:00:00Z'),
          approvedAt: new Date('2026-01-01T12:00:00Z'),
        }),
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
        isAdmin: false,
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
        isAdmin: false,
        createdAt: new Date('2026-01-03T00:00:00Z'),
      },
      {
        id: 'member-9',
        name: '회원9',
        cohortId: 'cohort-1',
        cohortLabel: 'Hej 1기 (2026)',
        company: '테스트회사9',
        title: '대표',
        email: 'member9@example.test',
        status: 'approved',
        isAdmin: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        approvedAt: new Date('2026-01-01T12:00:00Z'),
      },
      {
        id: 'member-3',
        name: '회원3',
        cohortId: 'cohort-1',
        cohortLabel: 'Hej 1기 (2026)',
        company: '테스트회사3',
        title: '대표',
        email: 'member3@example.test',
        status: 'approved',
        isAdmin: false,
        createdAt: new Date('2026-01-05T00:00:00Z'),
        approvedAt: new Date('2026-01-06T00:00:00Z'),
      },
    ]);
  });

  it('승인 전 신청에는 승인 시각이 없다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1), makeMinimalMember(2, { status: 'rejected' })] });
    for (const item of await createListApplications(deps).execute(admin)) {
      expect(item).not.toHaveProperty('approvedAt');
    }
  });

  it('전화·링크·소개·사진은 넣지 않는다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1), makeAdminMember(2)] });
    for (const item of await createListApplications(deps).execute(admin)) {
      for (const field of ['phone', 'link', 'bio', 'promo', 'offer', 'photoPath', 'photoUrl', 'approvedBy']) {
        expect(item).not.toHaveProperty(field);
      }
    }
  });
});
