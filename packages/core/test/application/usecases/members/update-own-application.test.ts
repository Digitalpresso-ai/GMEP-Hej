import { describe, expect, it } from 'vitest';
import {
  createUpdateOwnApplication,
  type UpdateOwnApplicationInput,
} from '../../../../src/application/usecases/members/update-own-application';
import { NotFound, Validation } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeApprovedMember, makeMember } from '../../../support/fixtures';

const pendingViewer = { role: 'pending', memberId: 'member-1' } as const;

describe('내 신청서 수정', () => {
  it('전체 교체: 생략한 선택 항목은 값 없음으로 저장한다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1)] });
    const result = await createUpdateOwnApplication(deps).execute(pendingViewer, {
      name: '새이름',
      cohortId: 'cohort-2',
      company: '새회사',
    });

    const saved = await deps.members.findById('member-1');
    expect(saved).toMatchObject({ name: '새이름', cohortId: 'cohort-2', company: '새회사' });
    for (const field of ['title', 'field', 'city', 'phone', 'link', 'bio', 'promo', 'offer']) {
      expect(saved).not.toHaveProperty(field);
    }
    expect(result).toMatchObject({ name: '새이름', cohortLabel: 'Hej 2기 (2027)', company: '새회사', photoUrl: null });
    expect(result).not.toHaveProperty('phone');
  });

  it('이메일·상태·관리자 여부·사진 경로·동의 시각은 바뀌지 않는다', async () => {
    const original = makeMember(1);
    const deps = createInMemoryDependencies({ members: [original] });
    const forged = {
      name: '회원1',
      cohortId: 'cohort-1',
      email: 'other@example.test',
      status: 'approved',
      isAdmin: true,
      photoPath: 'members/member-2/profile-x.png',
      consentAt: new Date(0),
    };
    await createUpdateOwnApplication(deps).execute(pendingViewer, forged as UpdateOwnApplicationInput);
    expect(await deps.members.findById('member-1')).toMatchObject({
      email: original.email,
      status: 'pending',
      isAdmin: false,
      photoPath: original.photoPath,
      consentAt: original.consentAt,
    });
  });

  it('승인 회원이 수정하면 사진 조회 주소를 함께 돌려준다', async () => {
    const deps = createInMemoryDependencies({ members: [makeApprovedMember(1)] });
    const result = await createUpdateOwnApplication(deps).execute(
      { role: 'approved', memberId: 'member-1' },
      { name: '회원1', cohortId: 'cohort-1' },
    );
    expect(result.photoUrl).toBe('https://storage.example.test/view/members/member-1/profile.jpg?signed=1');
  });

  it('없는 기수면 Validation이고 저장하지 않는다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1)] });
    const run = createUpdateOwnApplication(deps).execute(pendingViewer, { name: '새이름', cohortId: 'cohort-x' });
    await expect(run).rejects.toBeInstanceOf(Validation);
    await expect(run).rejects.toMatchObject({ issues: [{ path: 'cohortId' }] });
    expect((await deps.members.findById('member-1'))?.name).toBe('회원1');
  });

  it('회원 행이 없으면 NotFound', async () => {
    const deps = createInMemoryDependencies();
    await expect(
      createUpdateOwnApplication(deps).execute(pendingViewer, { name: '새이름', cohortId: 'cohort-1' }),
    ).rejects.toBeInstanceOf(NotFound);
  });
});
