import { Forbidden, Unauthenticated } from './errors';
import type { Role, Viewer } from './viewer';

// 개발 요청서 3-2 권한 표와 같은 내용을 유지한다. 행동을 추가하면 test/domain/policy.test.ts의 기대값 표에도 추가한다.

export interface PolicyRule {
  readonly roles: readonly Role[];
  /** true이면 역할 조건에 더해 resource.ownerId가 viewer.memberId와 같거나 viewer가 관리자여야 한다. */
  readonly ownerOnly: boolean;
}

const everyone: readonly Role[] = ['anon', 'pending', 'approved', 'admin'];
const signedIn: readonly Role[] = ['pending', 'approved', 'admin'];
const approvedUp: readonly Role[] = ['approved', 'admin'];
const adminOnly: readonly Role[] = ['admin'];

const open = (roles: readonly Role[]): PolicyRule => ({ roles, ownerOnly: false });
const owned = (roles: readonly Role[]): PolicyRule => ({ roles, ownerOnly: true });

export const policy = {
  // 누구나
  'home.viewSummary': open(everyone),
  'news.list': open(everyone),
  'coup.list': open(everyone),
  'bylaws.view': open(everyone),
  'cohort.list': open(everyone),
  'auth.signUp': open(everyone),
  'auth.signIn': open(everyone),
  'auth.requestPasswordReset': open(everyone),
  // 재설정 메일 링크를 연 사람은 로그인 전이다.
  'auth.resetPassword': open(everyone),
  // 비로그인은 role만 받는다.
  'auth.viewMe': open(everyone),

  // 로그인한 모든 회원(반려 포함)
  'auth.signOut': open(signedIn),
  'auth.changePassword': open(signedIn),
  'member.viewOwnApplication': open(signedIn),
  'member.updateOwnApplication': open(signedIn),
  'member.uploadOwnPhoto': open(signedIn),
  'member.withdraw': open(signedIn),

  // 승인 동문 이상
  'member.list': open(approvedUp),
  'member.viewProfile': open(approvedUp),
  'news.create': open(approvedUp),
  'news.update': owned(approvedUp),
  'news.delete': owned(approvedUp),
  'coup.create': open(approvedUp),
  'coup.update': owned(approvedUp),
  'coup.delete': owned(approvedUp),
  'coup.toggleInterest': open(approvedUp),
  'coup.listInterested': owned(approvedUp),
  'photo.list': open(approvedUp),
  'photo.create': open(approvedUp),
  'photo.delete': owned(approvedUp),
  'dues.view': open(approvedUp),

  // 관리자만
  'admin.listApplications': open(adminOnly),
  'admin.approveMember': open(adminOnly),
  'admin.rejectMember': open(adminOnly),
  'admin.revokeApproval': open(adminOnly),
  'admin.grantAdmin': open(adminOnly),
  'admin.revokeAdmin': open(adminOnly),
  'admin.exportMembersCsv': open(adminOnly),
  'admin.updateCohorts': open(adminOnly),
  'admin.updateDuesSettings': open(adminOnly),
  'admin.markDuesPaid': open(adminOnly),
  'admin.hidePost': open(adminOnly),
  'admin.deletePost': open(adminOnly),
  'bylaws.revise': open(adminOnly),
} as const satisfies Record<string, PolicyRule>;

export type Action = keyof typeof policy;

export const actions = Object.keys(policy) as Action[];

/** 소유 조건 판정에 쓰는 대상. 작성자가 탈퇴한 게시물은 ownerId가 null이다. */
export interface OwnedResource {
  readonly ownerId: string | null;
}

export function allowedRoles(action: Action): readonly Role[] {
  return policy[action].roles;
}

export function isOwnerOnly(action: Action): boolean {
  return policy[action].ownerOnly;
}

/**
 * 소유 조건 행동에 resource를 넘기지 않으면 관리자만 허용한다.
 * 유스케이스는 대상을 먼저 조회한 뒤 resource와 함께 검사한다.
 */
export function can(viewer: Viewer, action: Action, resource?: OwnedResource): boolean {
  const rule: PolicyRule = policy[action];
  if (!rule.roles.includes(viewer.role)) return false;
  if (!rule.ownerOnly || viewer.role === 'admin') return true;
  return resource !== undefined && resource.ownerId !== null && resource.ownerId === viewer.memberId;
}

/** 비로그인이 로그인 필요한 행동을 하면 Unauthenticated, 그 밖의 거부는 Forbidden을 발생시킨다. */
export function authorize(viewer: Viewer, action: Action, resource?: OwnedResource): void {
  if (can(viewer, action, resource)) return;
  if (viewer.role === 'anon') throw new Unauthenticated();
  throw new Forbidden();
}
