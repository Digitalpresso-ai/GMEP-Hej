import { describe, expect, it } from 'vitest';
import { createViewMe } from '../../../../src/application/usecases/auth/view-me';
import { anonymousViewer } from '../../../../src/domain/viewer';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeApprovedMember, makeMember } from '../../../support/fixtures';

describe('내 상태 조회', () => {
  const deps = createInMemoryDependencies({ members: [makeMember(1, { status: 'rejected' }), makeApprovedMember(2)] });
  const viewMe = createViewMe(deps);

  it('비로그인은 role만', async () => {
    expect(await viewMe.execute(anonymousViewer)).toEqual({ role: 'anon' });
  });

  it('로그인 회원은 role, memberId, status, name', async () => {
    expect(await viewMe.execute({ role: 'approved', memberId: 'member-2' })).toEqual({
      role: 'approved',
      memberId: 'member-2',
      status: 'approved',
      name: '회원2',
    });
    expect(await viewMe.execute({ role: 'pending', memberId: 'member-1' })).toEqual({
      role: 'pending',
      memberId: 'member-1',
      status: 'rejected',
      name: '회원1',
    });
  });

  it('회원 행이 사라졌으면 비로그인과 같다', async () => {
    expect(await viewMe.execute({ role: 'pending', memberId: 'member-x' })).toEqual({ role: 'anon' });
  });
});
