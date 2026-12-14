import { describe, expect, it } from 'vitest';
import { anonymousViewer, roleOf, viewerOf } from '../../src/domain/viewer';
import { makeAdminMember, makeApprovedMember, makeMember } from '../support/fixtures';

describe('roleOf', () => {
  it.each([
    ['회원 없음', null, 'anon'],
    ['승인 대기', makeMember(1), 'pending'],
    ['반려', makeMember(1, { status: 'rejected' }), 'pending'],
    ['반려 + isAdmin', makeMember(1, { status: 'rejected', isAdmin: true }), 'pending'],
    ['승인 대기 + isAdmin', makeMember(1, { isAdmin: true }), 'pending'],
    ['승인', makeApprovedMember(1), 'approved'],
    ['승인 + isAdmin', makeAdminMember(1), 'admin'],
  ])('%s → %s', (_label, member, role) => {
    expect(roleOf(member)).toBe(role);
  });
});

describe('viewerOf', () => {
  it('회원이 없으면 memberId가 null인 anon', () => {
    expect(viewerOf(null)).toEqual({ role: 'anon', memberId: null });
    expect(viewerOf(null)).toBe(anonymousViewer);
  });

  it('회원이 있으면 역할과 회원 ID를 가진다', () => {
    expect(viewerOf(makeAdminMember(3))).toEqual({ role: 'admin', memberId: 'member-3' });
    expect(viewerOf(makeMember(4, { status: 'rejected' }))).toEqual({ role: 'pending', memberId: 'member-4' });
  });
});
