import { Conflict } from './errors';

export type MemberStatus = 'pending' | 'approved' | 'rejected';

export const memberStatuses: readonly MemberStatus[] = ['pending', 'approved', 'rejected'];

/** 가입 화면에서 받는 선택 항목. 값이 없으면 속성이 없다(null을 쓰지 않는다). */
export interface MemberOptionalFields {
  company?: string;
  title?: string;
  field?: string;
  city?: string;
  phone?: string;
  link?: string;
  /** 한 줄 소개 */
  bio?: string;
  /** 회사·제품 소개 */
  promo?: string;
  /** 협업 역량 */
  offer?: string;
}

/** 본인이 신청서 화면에서 고칠 수 있는 항목 */
export interface MemberProfileFields extends MemberOptionalFields {
  name: string;
  cohortId: string;
}

export interface Member extends MemberProfileFields {
  /** 인증 계정 ID와 같은 값 */
  readonly id: string;
  email: string;
  /** 저장소 경로. 서명 주소가 아니다. */
  photoPath: string | null;
  status: MemberStatus;
  isAdmin: boolean;
  consentAt: Date;
  createdAt: Date;
  approvedAt: Date | null;
  approvedBy: string | null;
}

export const memberOptionalFieldNames = [
  'company',
  'title',
  'field',
  'city',
  'phone',
  'link',
  'bio',
  'promo',
  'offer',
] as const satisfies readonly (keyof MemberOptionalFields)[];

/** 선택 항목 중 값이 있는 것만 복사한다. 입력 객체에 섞인 다른 속성(이메일, 상태 등)은 복사하지 않는다. */
export function pickOptionalFields(source: MemberOptionalFields): MemberOptionalFields {
  const result: MemberOptionalFields = {};
  for (const key of memberOptionalFieldNames) {
    const value = source[key];
    if (value !== undefined) result[key] = value;
  }
  return result;
}

/** 인증 공급자와 같은 규칙으로 비교하기 위해 저장 전에 적용한다. 저장소는 정확히 일치하는 값만 찾는다. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export interface NewMemberInput extends MemberProfileFields {
  id: string;
  email: string;
  photoPath?: string | null;
  consentAt: Date;
  createdAt: Date;
}

/** 가입 직후 회원. 상태는 승인 대기, 관리자 아님. */
export function createPendingMember(input: NewMemberInput): Member {
  const member: Member = {
    id: input.id,
    name: input.name,
    cohortId: input.cohortId,
    email: normalizeEmail(input.email),
    photoPath: input.photoPath ?? null,
    status: 'pending',
    isAdmin: false,
    consentAt: input.consentAt,
    createdAt: input.createdAt,
    approvedAt: null,
    approvedBy: null,
  };
  for (const key of memberOptionalFieldNames) {
    const value = input[key];
    if (value !== undefined) member[key] = value;
  }
  return member;
}

/** 승인 대기 또는 반려 → 승인. 반려한 신청을 다시 승인할 수 있다. */
export function approveMember(member: Member, by: { adminId: string; at: Date }): Member {
  if (member.status === 'approved') throw new Conflict('이미 승인된 회원입니다.');
  return { ...member, status: 'approved', approvedAt: by.at, approvedBy: by.adminId };
}

/** 승인 대기 → 반려. 승인된 회원은 승인 취소를 쓴다. */
export function rejectMember(member: Member): Member {
  if (member.status !== 'pending') throw new Conflict('승인 대기 중인 신청만 반려할 수 있습니다.');
  return { ...member, status: 'rejected' };
}

/**
 * 승인 → 승인 대기.
 * 관리자는 먼저 관리자 해제를 해야 한다. 해제 없이 취소하면 다시 승인될 때 관리자 권한이 함께 돌아온다.
 */
export function revokeApproval(member: Member): Member {
  if (member.status !== 'approved') throw new Conflict('승인된 회원만 승인을 취소할 수 있습니다.');
  if (member.isAdmin) throw new Conflict('관리자는 관리자 해제 후 승인을 취소할 수 있습니다.');
  return { ...member, status: 'pending', approvedAt: null, approvedBy: null };
}

/** 승인된 회원만 관리자로 지정한다. */
export function grantAdmin(member: Member): Member {
  if (member.status !== 'approved') throw new Conflict('승인된 회원만 관리자로 지정할 수 있습니다.');
  if (member.isAdmin) throw new Conflict('이미 관리자입니다.');
  return { ...member, isAdmin: true };
}

/** 마지막 관리자인지는 유스케이스가 저장소의 countAdmins로 확인한다. */
export function revokeAdmin(member: Member): Member {
  if (!member.isAdmin) throw new Conflict('관리자가 아닙니다.');
  return { ...member, isAdmin: false };
}
