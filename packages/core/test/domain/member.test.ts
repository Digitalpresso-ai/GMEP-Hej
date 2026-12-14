import { describe, expect, it } from 'vitest';
import { Conflict } from '../../src/domain/errors';
import {
  approveMember,
  createPendingMember,
  grantAdmin,
  normalizeEmail,
  rejectMember,
  revokeAdmin,
  revokeApproval,
} from '../../src/domain/member';
import { makeAdminMember, makeApprovedMember, makeMember } from '../support/fixtures';

const at = new Date('2026-03-01T09:00:00.000Z');

describe('createPendingMember', () => {
  it('승인 대기·관리자 아님으로 만들고 이메일을 소문자로 바꾼다', () => {
    const member = createPendingMember({
      id: 'member-1',
      name: '회원1',
      cohortId: 'cohort-1',
      email: ' Member1@Example.TEST ',
      company: '테스트회사1',
      consentAt: at,
      createdAt: at,
    });
    expect(member).toEqual({
      id: 'member-1',
      name: '회원1',
      cohortId: 'cohort-1',
      email: 'member1@example.test',
      company: '테스트회사1',
      photoPath: null,
      status: 'pending',
      isAdmin: false,
      consentAt: at,
      createdAt: at,
      approvedAt: null,
      approvedBy: null,
    });
    expect('title' in member).toBe(false);
  });

  it('normalizeEmail은 앞뒤 공백을 지우고 소문자로 바꾼다', () => {
    expect(normalizeEmail('  A@B.TEST ')).toBe('a@b.test');
  });
});

describe('상태 전이', () => {
  it('승인 대기 → 승인: 승인 시각과 승인한 관리자를 기록한다', () => {
    const approved = approveMember(makeMember(1), { adminId: 'member-9', at });
    expect(approved).toMatchObject({ status: 'approved', approvedAt: at, approvedBy: 'member-9' });
  });

  it('반려 → 승인을 허용한다', () => {
    const approved = approveMember(makeMember(1, { status: 'rejected' }), { adminId: 'member-9', at });
    expect(approved.status).toBe('approved');
  });

  it('이미 승인된 회원을 다시 승인하면 Conflict', () => {
    expect(() => approveMember(makeApprovedMember(1), { adminId: 'member-9', at })).toThrow(Conflict);
  });

  it('승인 대기 → 반려', () => {
    expect(rejectMember(makeMember(1)).status).toBe('rejected');
  });

  it.each(['approved', 'rejected'] as const)('%s 상태는 반려할 수 없다', (status) => {
    expect(() => rejectMember(makeMember(1, { status }))).toThrow(Conflict);
  });

  it('승인 → 승인 대기: 승인 기록을 지운다', () => {
    const revoked = revokeApproval(makeApprovedMember(1));
    expect(revoked).toMatchObject({ status: 'pending', approvedAt: null, approvedBy: null });
  });

  it.each(['pending', 'rejected'] as const)('%s 상태는 승인 취소할 수 없다', (status) => {
    expect(() => revokeApproval(makeMember(1, { status }))).toThrow(Conflict);
  });

  it('관리자는 관리자 해제 전에 승인 취소할 수 없다', () => {
    expect(() => revokeApproval(makeAdminMember(1))).toThrow(Conflict);
  });

  it('원래 값을 바꾸지 않는다', () => {
    const original = makeMember(1);
    approveMember(original, { adminId: 'member-9', at });
    expect(original.status).toBe('pending');
  });
});

describe('관리자 지정·해제', () => {
  it('승인된 회원을 관리자로 지정한다', () => {
    expect(grantAdmin(makeApprovedMember(1)).isAdmin).toBe(true);
  });

  it.each(['pending', 'rejected'] as const)('%s 상태는 관리자로 지정할 수 없다', (status) => {
    expect(() => grantAdmin(makeMember(1, { status }))).toThrow(Conflict);
  });

  it('이미 관리자이면 Conflict', () => {
    expect(() => grantAdmin(makeAdminMember(1))).toThrow(Conflict);
  });

  it('관리자를 해제한다', () => {
    const member = revokeAdmin(makeAdminMember(1));
    expect(member).toMatchObject({ isAdmin: false, status: 'approved' });
  });

  it('관리자가 아니면 해제할 때 Conflict', () => {
    expect(() => revokeAdmin(makeApprovedMember(1))).toThrow(Conflict);
  });
});
