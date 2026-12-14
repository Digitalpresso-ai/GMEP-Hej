import { Conflict, NotFound } from '@gmep-hej/core';
import {
  createInMemoryDependencies,
  makeAdminMember,
  makeApprovedMember,
  makeMember,
} from '@gmep-hej/core/test-support';
import { describe, expect, it } from 'vitest';
import { grantFirstAdmin } from '../../src/ops/grant-first-admin';

const now = new Date('2026-12-01T00:00:00.000Z');

describe('grantFirstAdmin', () => {
  it('승인 대기 회원을 이메일로 찾아 승인하고 관리자로 지정한다. 승인자는 본인 ID다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1)], now });

    const result = await grantFirstAdmin(deps, ' Member1@Example.test ');

    expect(result).toEqual({ memberId: 'member-1', approved: true, granted: true });
    expect(await deps.members.findById('member-1')).toMatchObject({
      status: 'approved',
      isAdmin: true,
      approvedAt: now,
      approvedBy: 'member-1',
    });
    expect(deps.mailer.sent).toEqual([]);
  });

  it('반려된 회원도 승인하고 관리자로 지정한다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1, { status: 'rejected' })], now });

    expect(await grantFirstAdmin(deps, 'member1@example.test')).toEqual({ memberId: 'member-1', approved: true, granted: true });
    expect(await deps.members.findById('member-1')).toMatchObject({ status: 'approved', isAdmin: true });
  });

  it('이미 승인된 회원은 승인 기록을 그대로 두고 관리자로만 지정한다', async () => {
    const member = makeApprovedMember(1);
    const deps = createInMemoryDependencies({ members: [member], now });

    expect(await grantFirstAdmin(deps, 'member1@example.test')).toEqual({ memberId: 'member-1', approved: false, granted: true });
    expect(await deps.members.findById('member-1')).toMatchObject({
      isAdmin: true,
      approvedAt: member.approvedAt,
      approvedBy: member.approvedBy,
    });
  });

  it('이미 관리자이면 바꾸지 않고 성공한다', async () => {
    const admin = makeAdminMember(1);
    const deps = createInMemoryDependencies({ members: [admin], now });

    expect(await grantFirstAdmin(deps, 'member1@example.test')).toEqual({ memberId: 'member-1', approved: false, granted: false });
    expect(await deps.members.findById('member-1')).toEqual(admin);
  });

  it('가입한 회원이 없으면 NotFound로 끝나고 아무것도 저장하지 않는다', async () => {
    const deps = createInMemoryDependencies({ members: [makeMember(1)], now });

    const error: unknown = await grantFirstAdmin(deps, 'nobody@example.test').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(NotFound);
    expect(error).not.toBeInstanceOf(Conflict);
    expect((error as Error).message).toContain('가입한 회원이 없습니다');
    expect(await deps.members.findById('member-1')).toMatchObject({ status: 'pending', isAdmin: false });
  });
});
