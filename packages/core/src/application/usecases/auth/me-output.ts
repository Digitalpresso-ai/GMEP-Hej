import type { Member, MemberStatus } from '../../../domain/member';
import { roleOf, type Role } from '../../../domain/viewer';

/** 내 상태. 비로그인은 role만 가진다. */
export interface MeOutput {
  readonly role: Role;
  readonly memberId?: string;
  readonly status?: MemberStatus;
  readonly name?: string;
}

export function toMeOutput(member: Member | null): MeOutput {
  if (member === null) return { role: 'anon' };
  return { role: roleOf(member), memberId: member.id, status: member.status, name: member.name };
}
