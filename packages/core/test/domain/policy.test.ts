import { describe, expect, it } from 'vitest';
import { Forbidden, Unauthenticated } from '../../src/domain/errors';
import { actions, allowedRoles, authorize, can, isOwnerOnly, type Action } from '../../src/domain/policy';
import { anonymousViewer, roles, type Role, type Viewer } from '../../src/domain/viewer';

// 개발 요청서 3-2 권한 표를 정책 파일과 따로 다시 적은 기대값이다. 홈 요약·소식·Co-up·정관 열람은
// 사용자 결정으로 승인 동문 이상으로 좁혔다(3-2 표는 누구나 열람).
// O: 허용, X: 거부, 소유: 승인 동문은 본인 소유 대상만, 관리자는 모든 대상.
type Cell = 'O' | 'X' | '소유';
type Row = readonly [anon: Cell, pending: Cell, approved: Cell, admin: Cell];

const expected: Record<string, Row> = {
  'cohort.list': ['O', 'O', 'O', 'O'],
  'auth.signUp': ['O', 'O', 'O', 'O'],
  'auth.signIn': ['O', 'O', 'O', 'O'],
  'auth.requestPasswordReset': ['O', 'O', 'O', 'O'],
  'auth.resetPassword': ['O', 'O', 'O', 'O'],
  'auth.viewMe': ['O', 'O', 'O', 'O'],

  'auth.signOut': ['X', 'O', 'O', 'O'],
  'auth.changePassword': ['X', 'O', 'O', 'O'],
  'member.viewOwnApplication': ['X', 'O', 'O', 'O'],
  'member.updateOwnApplication': ['X', 'O', 'O', 'O'],
  'member.uploadOwnPhoto': ['X', 'O', 'O', 'O'],
  'member.withdraw': ['X', 'O', 'O', 'O'],

  'member.list': ['X', 'X', 'O', 'O'],
  'member.viewProfile': ['X', 'X', 'O', 'O'],
  'home.viewSummary': ['X', 'X', 'O', 'O'],
  'news.list': ['X', 'X', 'O', 'O'],
  'coup.list': ['X', 'X', 'O', 'O'],
  'bylaws.view': ['X', 'X', 'O', 'O'],
  'bylaws.listRevisions': ['X', 'X', 'O', 'O'],
  'news.create': ['X', 'X', 'O', 'O'],
  'news.update': ['X', 'X', '소유', 'O'],
  'news.delete': ['X', 'X', '소유', 'O'],
  'coup.create': ['X', 'X', 'O', 'O'],
  'coup.update': ['X', 'X', '소유', 'O'],
  'coup.delete': ['X', 'X', '소유', 'O'],
  'coup.toggleInterest': ['X', 'X', 'O', 'O'],
  'coup.listInterested': ['X', 'X', '소유', 'O'],
  'photo.list': ['X', 'X', 'O', 'O'],
  'photo.create': ['X', 'X', 'O', 'O'],
  'photo.update': ['X', 'X', '소유', 'O'],
  'photo.delete': ['X', 'X', '소유', 'O'],
  'dues.view': ['X', 'X', 'O', 'O'],

  'admin.listApplications': ['X', 'X', 'X', 'O'],
  'admin.approveMember': ['X', 'X', 'X', 'O'],
  'admin.rejectMember': ['X', 'X', 'X', 'O'],
  'admin.revokeApproval': ['X', 'X', 'X', 'O'],
  'admin.grantAdmin': ['X', 'X', 'X', 'O'],
  'admin.revokeAdmin': ['X', 'X', 'X', 'O'],
  'admin.exportMembersCsv': ['X', 'X', 'X', 'O'],
  'admin.listCohorts': ['X', 'X', 'X', 'O'],
  'admin.updateCohorts': ['X', 'X', 'X', 'O'],
  'admin.updateDuesSettings': ['X', 'X', 'X', 'O'],
  'admin.listDuesPayments': ['X', 'X', 'X', 'O'],
  'admin.markDuesPaid': ['X', 'X', 'X', 'O'],
  'admin.hidePost': ['X', 'X', 'X', 'O'],
  'admin.unhidePost': ['X', 'X', 'X', 'O'],
  'admin.deletePost': ['X', 'X', 'X', 'O'],
  'bylaws.revise': ['X', 'X', 'X', 'O'],
};

const viewers: Record<Role, Viewer> = {
  anon: anonymousViewer,
  pending: { role: 'pending', memberId: 'member-1' },
  approved: { role: 'approved', memberId: 'member-1' },
  admin: { role: 'admin', memberId: 'member-1' },
};

const ownResource = { ownerId: 'member-1' };
const othersResource = { ownerId: 'member-2' };
const orphanResource = { ownerId: null };

describe('권한 정책 표', () => {
  it('정책 표와 기대값 표의 행동 목록이 같다', () => {
    expect([...actions].sort()).toEqual(Object.keys(expected).sort());
  });

  describe.each(actions)('%s', (action: Action) => {
    const row = expected[action];

    it.each(roles.map((role, index) => [role, index] as const))('%s', (role, index) => {
      expect(row, `기대값 표에 ${action}이 없습니다`).toBeDefined();
      const cell = row![index]!;
      const viewer = viewers[role];

      if (cell === 'O') {
        expect(can(viewer, action, ownResource)).toBe(true);
        expect(can(viewer, action, othersResource)).toBe(true);
        expect(() => authorize(viewer, action, othersResource)).not.toThrow();
      } else if (cell === '소유') {
        expect(can(viewer, action, ownResource)).toBe(true);
        expect(can(viewer, action, othersResource)).toBe(false);
        expect(can(viewer, action, orphanResource)).toBe(false);
        expect(can(viewer, action)).toBe(false);
        expect(() => authorize(viewer, action, othersResource)).toThrow(Forbidden);
      } else {
        expect(can(viewer, action, ownResource)).toBe(false);
        expect(can(viewer, action)).toBe(false);
        expect(() => authorize(viewer, action, ownResource)).toThrow(
          role === 'anon' ? Unauthenticated : Forbidden,
        );
      }
    });
  });

  it('소유 조건 행동은 관리자에게 대상과 무관하게 허용된다', () => {
    const ownerActions = actions.filter(isOwnerOnly);
    expect(ownerActions.sort()).toEqual(
      Object.entries(expected)
        .filter(([, row]) => row.includes('소유'))
        .map(([action]) => action)
        .sort(),
    );
    for (const action of ownerActions) {
      expect(can(viewers.admin, action, othersResource)).toBe(true);
      expect(can(viewers.admin, action, orphanResource)).toBe(true);
      expect(can(viewers.admin, action)).toBe(true);
    }
  });

  it('소유 조건 행동은 본인 소유여도 승인 대기자에게 거부한다', () => {
    expect(() => authorize(viewers.pending, 'news.update', ownResource)).toThrow(Forbidden);
    expect(() => authorize(viewers.anon, 'news.update', { ownerId: null })).toThrow(Unauthenticated);
  });

  it('allowedRoles는 라우트 선언에 쓸 역할 목록을 돌려준다', () => {
    expect(allowedRoles('member.list')).toEqual(['approved', 'admin']);
    expect(allowedRoles('news.update')).toEqual(['approved', 'admin']);
    expect(allowedRoles('auth.signIn')).toEqual(['anon', 'pending', 'approved', 'admin']);
    expect(allowedRoles('news.list')).toEqual(['approved', 'admin']);
    expect(allowedRoles('cohort.list')).toEqual(['anon', 'pending', 'approved', 'admin']);
  });
});
