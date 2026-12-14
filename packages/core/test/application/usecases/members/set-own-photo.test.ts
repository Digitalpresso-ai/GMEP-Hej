import { describe, expect, it, vi } from 'vitest';
import { createSetOwnPhoto } from '../../../../src/application/usecases/members/set-own-photo';
import { NotFound, Validation } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeApprovedMember, makeMember } from '../../../support/fixtures';

const approvedViewer = { role: 'approved', memberId: 'member-1' } as const;
const newPath = 'members/member-1/profile-id-7.png';
const oldPath = 'members/member-1/profile.jpg';

describe('내 프로필 사진 지정', () => {
  it('새 경로를 저장하고 이전 사진을 삭제한 뒤 조회 주소를 돌려준다', async () => {
    const deps = createInMemoryDependencies({ members: [makeApprovedMember(1)] });
    const result = await createSetOwnPhoto(deps).execute(approvedViewer, { path: newPath });
    expect((await deps.members.findById('member-1'))?.photoPath).toBe(newPath);
    expect(deps.storage.deleted).toEqual([oldPath]);
    expect(result).toEqual({ photoUrl: `https://storage.example.test/view/${newPath}?signed=1` });
  });

  it('null이면 사진을 제거한다', async () => {
    const deps = createInMemoryDependencies({ members: [makeApprovedMember(1)] });
    expect(await createSetOwnPhoto(deps).execute(approvedViewer, { path: null })).toEqual({ photoUrl: null });
    expect((await deps.members.findById('member-1'))?.photoPath).toBeNull();
    expect(deps.storage.deleted).toEqual([oldPath]);
  });

  it('이전 사진이 없으면 삭제를 요청하지 않는다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1, { photoPath: null })] });
    await createSetOwnPhoto(deps).execute({ role: 'pending', memberId: 'member-1' }, { path: newPath });
    expect(deps.storage.deleted).toEqual([]);
  });

  it('같은 경로를 다시 지정하면 저장·삭제하지 않는다', async () => {
    const deps = createInMemoryDependencies({ members: [makeApprovedMember(1, { photoPath: newPath })] });
    const save = vi.spyOn(deps.members, 'save');
    await createSetOwnPhoto(deps).execute(approvedViewer, { path: newPath });
    expect(save).not.toHaveBeenCalled();
    expect(deps.storage.deleted).toEqual([]);
  });

  it('승인 대기 회원은 저장하지만 조회 주소를 받지 않는다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1)] });
    const result = await createSetOwnPhoto(deps).execute({ role: 'pending', memberId: 'member-1' }, { path: newPath });
    expect(result).toEqual({ photoUrl: null });
    expect((await deps.members.findById('member-1'))?.photoPath).toBe(newPath);
    expect(deps.storage.viewRequests).toEqual([]);
  });

  it('저장이 실패하면 이전 사진을 삭제하지 않는다', async () => {
    const deps = createInMemoryDependencies({ members: [makeApprovedMember(1)] });
    vi.spyOn(deps.members, 'save').mockRejectedValueOnce(new Error('저장 실패'));
    await expect(createSetOwnPhoto(deps).execute(approvedViewer, { path: newPath })).rejects.toThrow('저장 실패');
    expect(deps.storage.deleted).toEqual([]);
  });

  it.each([
    'members/member-2/profile-id-1.png',
    'members/member-1/../member-2/profile-id-1.png',
    'members/member-1/profile-id-1.gif',
    'members/member-1/other.png',
    'members/member-10/profile-id-1.png',
    'activity/member-1/profile-id-1.png',
  ])('본인 규칙에 맞지 않는 경로 %s는 Validation', async (path) => {
    const deps = createInMemoryDependencies({ members: [makeApprovedMember(1)] });
    const run = createSetOwnPhoto(deps).execute(approvedViewer, { path });
    await expect(run).rejects.toBeInstanceOf(Validation);
    await expect(run).rejects.toMatchObject({ issues: [{ path: 'path' }] });
    expect((await deps.members.findById('member-1'))?.photoPath).toBe(oldPath);
  });

  it('회원 행이 없으면 NotFound', async () => {
    const deps = createInMemoryDependencies();
    await expect(createSetOwnPhoto(deps).execute(approvedViewer, { path: null })).rejects.toBeInstanceOf(NotFound);
  });
});
