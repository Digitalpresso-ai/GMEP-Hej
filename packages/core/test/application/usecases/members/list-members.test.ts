import { describe, expect, it } from 'vitest';
import { createListMembers } from '../../../../src/application/usecases/members/list-members';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember, makeMinimalMember } from '../../../support/fixtures';

const viewer = { role: 'approved', memberId: 'member-1' } as const;
const contactFields = ['email', 'phone', 'link', 'bio', 'promo'];

function setup() {
  return createInMemoryDependencies({
    members: [
      makeApprovedMember(1, { name: '다동문' }),
      makeAdminMember(2, { name: '가동문', cohortId: 'cohort-2' }),
      makeMinimalMember(3, { name: '나동문', status: 'approved', approvedAt: new Date(0), approvedBy: 'member-2' }),
      makeMember(4, { name: '가대기' }),
      makeMember(5, { name: '가반려', status: 'rejected' }),
    ],
  });
}

describe('명부 목록', () => {
  it('승인 회원(관리자 포함)만 이름 오름차순으로 돌려준다', async () => {
    const result = await createListMembers(setup()).execute(viewer);
    expect(result.map((card) => card.name)).toEqual(['가동문', '나동문', '다동문']);
  });

  it('카드 필드에 기수 이름과 사진 조회 주소를 붙이고 연락처는 넣지 않는다', async () => {
    const result = await createListMembers(setup()).execute(viewer);
    expect(result[0]).toEqual({
      id: 'member-2',
      name: '가동문',
      cohortId: 'cohort-2',
      cohortLabel: 'Hej 2기 (2027)',
      company: '테스트회사2',
      title: '대표',
      field: '제조',
      city: '서울',
      offer: '회원2의 협업 역량',
      photoUrl: 'https://storage.example.test/view/members/member-2/profile.jpg?signed=1',
    });
    for (const card of result) {
      for (const field of [...contactFields, 'photoPath', 'status', 'isAdmin']) expect(card).not.toHaveProperty(field);
    }
  });

  it('값이 없는 선택 항목은 속성이 없고 사진이 없으면 photoUrl은 null', async () => {
    const result = await createListMembers(setup()).execute(viewer);
    expect(result[1]).toEqual({
      id: 'member-3',
      name: '나동문',
      cohortId: 'cohort-1',
      cohortLabel: 'Hej 1기 (2026)',
      photoUrl: null,
    });
  });

  it('사진 경로를 한 번에 넘겨 조회 주소를 받는다', async () => {
    const deps = setup();
    await createListMembers(deps).execute(viewer);
    expect(deps.storage.viewRequests).toHaveLength(1);
    expect([...deps.storage.viewRequests[0]!].sort()).toEqual([
      'members/member-1/profile.jpg',
      'members/member-2/profile.jpg',
    ]);
  });

  it('사진이 있는 회원이 없으면 저장소에 조회 주소를 요청하지 않는다', async () => {
    const deps = createInMemoryDependencies({ members: [makeApprovedMember(1, { photoPath: null })] });
    expect(await createListMembers(deps).execute(viewer)).toHaveLength(1);
    expect(deps.storage.viewRequests).toEqual([]);
  });

  it('기수가 삭제된 회원은 cohortLabel이 빈 문자열', async () => {
    const deps = createInMemoryDependencies({ members: [makeApprovedMember(1, { cohortId: 'cohort-x' })] });
    expect((await createListMembers(deps).execute(viewer))[0]?.cohortLabel).toBe('');
  });
});
