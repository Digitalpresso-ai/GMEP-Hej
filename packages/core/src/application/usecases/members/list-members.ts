import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { loadCohortLabels, loadPhotoUrls, toMemberCardOutput, type MemberCardOutput } from './member-output';

export const listMembersAction = 'member.list' as const;

export type ListMembersDeps = Pick<UseCaseDependencies, 'members' | 'cohorts' | 'storage'>;

export type ListMembersOutput = MemberCardOutput[];

/** 동문 명부. 승인 회원(관리자 포함)만, 이름 오름차순. 카드에는 연락처가 없다. */
export function createListMembers(deps: ListMembersDeps): UseCase<void, ListMembersOutput> {
  return {
    action: listMembersAction,
    async execute(viewer) {
      authorize(viewer, listMembersAction);
      const members = await deps.members.listApproved();
      members.sort((a, b) => a.name.localeCompare(b.name, 'ko') || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      const labels = await loadCohortLabels(deps.cohorts);
      const urls = await loadPhotoUrls(deps.storage, members);
      return members.map((member) => toMemberCardOutput(member, labels, urls));
    },
  };
}
