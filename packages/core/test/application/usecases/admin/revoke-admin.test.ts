import { describe, expect, it } from 'vitest';
import {
  createRevokeAdmin,
  lastAdminMessage,
  selfRevokeMessage,
} from '../../../../src/application/usecases/admin/revoke-admin';
import { Conflict, NotFound } from '../../../../src/domain/errors';
import { recordCalls } from '../../../support/call-recorder';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember } from '../../../support/fixtures';

const admin = { role: 'admin', memberId: 'member-9' } as const;

describe('관리자 해제', () => {
  it('다른 관리자를 해제한다. 관리자 수 확인과 저장을 한 트랜잭션에서 한다', async () => {
    const source = createInMemoryDependencies({ members: [makeAdminMember(1), makeAdminMember(9)] });
    const { deps, calls } = recordCalls(source);
    expect(await createRevokeAdmin(deps).execute(admin, { memberId: 'member-1' })).toEqual({
      memberId: 'member-1',
      isAdmin: false,
    });
    expect(await source.members.findById('member-1')).toMatchObject({ isAdmin: false, status: 'approved' });
    expect(calls).toEqual([
      'unitOfWork.run',
      'unitOfWork.members.findById',
      'unitOfWork.members.countAdmins',
      'unitOfWork.members.save',
    ]);
  });

  it('자기 자신을 해제하면 Conflict이고 저장소를 조회하지 않는다', async () => {
    const source = createInMemoryDependencies({ members: [makeAdminMember(1), makeAdminMember(9)] });
    const { deps, calls } = recordCalls(source);
    await expect(createRevokeAdmin(deps).execute(admin, { memberId: 'member-9' })).rejects.toThrow(
      new Conflict(selfRevokeMessage),
    );
    expect(calls).toEqual([]);
    expect((await source.members.findById('member-9'))?.isAdmin).toBe(true);
  });

  it('마지막 관리자를 해제하면 Conflict이고 바꾸지 않는다', async () => {
    // 요청한 관리자의 행이 이미 해제된 상태(동시 요청)라서 대상이 유일한 관리자인 경우
    const deps = createInMemoryDependencies({ members: [makeAdminMember(1), makeApprovedMember(9)] });
    await expect(createRevokeAdmin(deps).execute(admin, { memberId: 'member-1' })).rejects.toThrow(
      new Conflict(lastAdminMessage),
    );
    expect((await deps.members.findById('member-1'))?.isAdmin).toBe(true);
  });

  it('관리자가 아닌 회원은 Conflict', async () => {
    const deps = createInMemoryDependencies({ members: [makeApprovedMember(1), makeAdminMember(9)] });
    await expect(createRevokeAdmin(deps).execute(admin, { memberId: 'member-1' })).rejects.toBeInstanceOf(Conflict);
  });

  it('없는 회원은 NotFound', async () => {
    const deps = createInMemoryDependencies({ members: [makeAdminMember(9)] });
    await expect(createRevokeAdmin(deps).execute(admin, { memberId: 'member-x' })).rejects.toBeInstanceOf(NotFound);
  });
});
