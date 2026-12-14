import { describe, expect, it } from 'vitest';
import { resolveViewer } from '../../src/application/resolve-viewer';
import { makeAdminMember, makeApprovedMember, makeMember } from '../support/fixtures';
import { InMemoryMemberRepository } from '../support/in-memory-repositories';

const members = new InMemoryMemberRepository([
  makeMember(1),
  makeMember(2, { status: 'rejected' }),
  makeApprovedMember(3),
  makeAdminMember(4),
]);

describe('resolveViewer', () => {
  it('계정 ID가 없으면 anon', async () => {
    expect(await resolveViewer(null, members)).toEqual({
      viewer: { role: 'anon', memberId: null },
      memberStatus: null,
    });
  });

  it('회원 행이 없는 계정은 anon', async () => {
    expect(await resolveViewer('member-x', members)).toEqual({
      viewer: { role: 'anon', memberId: null },
      memberStatus: null,
    });
  });

  it.each([
    ['member-1', 'pending', 'pending'],
    ['member-2', 'pending', 'rejected'],
    ['member-3', 'approved', 'approved'],
    ['member-4', 'admin', 'approved'],
  ] as const)('%s → 역할 %s, 상태 %s', async (id, role, status) => {
    expect(await resolveViewer(id, members)).toEqual({ viewer: { role, memberId: id }, memberStatus: status });
  });
});
