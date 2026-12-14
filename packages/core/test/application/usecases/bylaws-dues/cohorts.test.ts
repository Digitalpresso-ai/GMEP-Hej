import { describe, expect, it } from 'vitest';
import { createAddCohort } from '../../../../src/application/usecases/bylaws-dues/add-cohort';
import { createDeleteCohort } from '../../../../src/application/usecases/bylaws-dues/delete-cohort';
import { createListAdminCohorts } from '../../../../src/application/usecases/bylaws-dues/list-admin-cohorts';
import { createRenameCohort } from '../../../../src/application/usecases/bylaws-dues/rename-cohort';
import { createReorderCohorts } from '../../../../src/application/usecases/bylaws-dues/reorder-cohorts';
import { Conflict, NotFound } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { fixtureCohorts, makeAdminMember, makeApprovedMember, makeCohort, makeMember } from '../../../support/fixtures';

const admin = { role: 'admin', memberId: 'member-3' } as const;

function setup() {
  return createInMemoryDependencies({
    members: [
      makeMember(1, { cohortId: 'cohort-2' }),
      makeApprovedMember(2),
      makeAdminMember(3),
      makeMember(4, { status: 'rejected', cohortId: 'cohort-1' }),
    ],
    cohorts: [...fixtureCohorts, makeCohort(3)],
  });
}

describe('관리 화면 기수 목록', () => {
  it('순서대로, 기수별 회원 수와 승인 동문 수를 함께 돌려준다', async () => {
    expect(await createListAdminCohorts(setup()).execute(admin)).toEqual([
      { id: 'cohort-1', label: 'Hej 1기 (2026)', sortOrder: 1, memberCount: 3, approvedCount: 2 },
      { id: 'cohort-2', label: 'Hej 2기 (2027)', sortOrder: 2, memberCount: 1, approvedCount: 0 },
      { id: 'cohort-3', label: '테스트 3기', sortOrder: 3, memberCount: 0, approvedCount: 0 },
    ]);
  });
});

describe('기수 추가', () => {
  it('맨 뒤에 추가한다', async () => {
    const deps = setup();
    expect(await createAddCohort(deps).execute(admin, { label: 'Hej 3기 (2028)' })).toEqual({
      id: 'id-1',
      label: 'Hej 3기 (2028)',
      sortOrder: 4,
      memberCount: 0,
      approvedCount: 0,
    });
    expect((await deps.cohorts.list()).map((c) => c.id)).toEqual(['cohort-1', 'cohort-2', 'cohort-3', 'id-1']);
  });

  it('같은 이름(공백·대소문자 무시)이 있으면 Conflict', async () => {
    const deps = setup();
    await expect(createAddCohort(deps).execute(admin, { label: 'hej  1기 (2026)' })).rejects.toBeInstanceOf(Conflict);
    expect(await deps.cohorts.list()).toHaveLength(3);
  });
});

describe('기수 이름 변경', () => {
  it('이름을 바꾸고 회원 수를 함께 돌려준다', async () => {
    const deps = setup();
    expect(await createRenameCohort(deps).execute(admin, { cohortId: 'cohort-2', label: 'Hej 2기' })).toEqual({
      id: 'cohort-2',
      label: 'Hej 2기',
      sortOrder: 2,
      memberCount: 1,
      approvedCount: 0,
    });
    expect((await deps.cohorts.findById('cohort-2'))?.label).toBe('Hej 2기');
  });

  it('없는 기수는 NotFound, 다른 기수와 이름이 같으면 Conflict', async () => {
    const deps = setup();
    const rename = createRenameCohort(deps);
    await expect(rename.execute(admin, { cohortId: 'cohort-x', label: '새 이름' })).rejects.toBeInstanceOf(NotFound);
    await expect(rename.execute(admin, { cohortId: 'cohort-2', label: '테스트 3기' })).rejects.toBeInstanceOf(Conflict);
    await expect(rename.execute(admin, { cohortId: 'cohort-3', label: '테스트 3기' })).resolves.toMatchObject({ label: '테스트 3기' });
  });
});

describe('기수 순서 변경', () => {
  it('받은 순서대로 sortOrder를 다시 매기고 한 트랜잭션에서 저장한다', async () => {
    const deps = setup();
    const result = await createReorderCohorts(deps).execute(admin, { cohortIds: ['cohort-2', 'cohort-1', 'cohort-3'] });
    expect(result.map((c) => [c.id, c.sortOrder, c.memberCount])).toEqual([
      ['cohort-2', 1, 1],
      ['cohort-1', 2, 3],
      ['cohort-3', 3, 0],
    ]);
    expect((await deps.cohorts.list()).map((c) => c.id)).toEqual(['cohort-2', 'cohort-1', 'cohort-3']);
    expect(deps.unitOfWork.runs).toBe(1);
  });

  it('목록이 지금 기수 전체와 다르면 Conflict이고 저장하지 않는다', async () => {
    const deps = setup();
    const reorder = createReorderCohorts(deps);
    for (const cohortIds of [['cohort-2', 'cohort-1'], ['cohort-2', 'cohort-1', 'cohort-x'], ['cohort-1', 'cohort-1', 'cohort-2', 'cohort-3']]) {
      await expect(reorder.execute(admin, { cohortIds })).rejects.toBeInstanceOf(Conflict);
    }
    expect((await deps.cohorts.list()).map((c) => c.id)).toEqual(['cohort-1', 'cohort-2', 'cohort-3']);
  });
});

describe('기수 삭제', () => {
  it('쓰는 회원이 없는 기수를 삭제한다', async () => {
    const deps = setup();
    await createDeleteCohort(deps).execute(admin, { cohortId: 'cohort-3' });
    expect(await deps.cohorts.findById('cohort-3')).toBeNull();
    expect(deps.unitOfWork.runs).toBe(1);
  });

  it('승인 대기 신청만 쓰는 기수도 삭제하지 않고 Conflict', async () => {
    const deps = setup();
    await expect(createDeleteCohort(deps).execute(admin, { cohortId: 'cohort-2' })).rejects.toBeInstanceOf(Conflict);
    await expect(createDeleteCohort(deps).execute(admin, { cohortId: 'cohort-1' })).rejects.toBeInstanceOf(Conflict);
    expect(await deps.cohorts.list()).toHaveLength(3);
  });

  it('없는 기수는 NotFound', async () => {
    await expect(createDeleteCohort(setup()).execute(admin, { cohortId: 'cohort-x' })).rejects.toBeInstanceOf(NotFound);
  });
});
