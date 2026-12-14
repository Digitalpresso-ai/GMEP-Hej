import type { Member } from './member';

export type Role = 'anon' | 'pending' | 'approved' | 'admin';

export const roles: readonly Role[] = ['anon', 'pending', 'approved', 'admin'];

export type AnonymousViewer = { readonly role: 'anon'; readonly memberId: null };
export type MemberViewer = { readonly role: Exclude<Role, 'anon'>; readonly memberId: string };
export type Viewer = AnonymousViewer | MemberViewer;

export const anonymousViewer: AnonymousViewer = Object.freeze({ role: 'anon', memberId: null });

/**
 * 반려된 회원도 'pending' 역할이다. 추가 권한이 없고 본인 신청서만 볼 수 있다.
 * 신청서 화면에서 대기와 반려를 구분하려면 member.status를 따로 전달한다.
 */
export function roleOf(member: Member | null): Role {
  if (member === null) return 'anon';
  if (member.status === 'approved') return member.isAdmin ? 'admin' : 'approved';
  return 'pending';
}

export function viewerOf(member: Member | null): Viewer {
  if (member === null) return anonymousViewer;
  return { role: roleOf(member) as MemberViewer['role'], memberId: member.id };
}
