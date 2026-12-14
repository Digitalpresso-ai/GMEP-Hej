import { NotFound } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { loadCohortLabels, loadPhotoUrls, toMemberProfileOutput, type MemberProfileOutput } from './member-output';

export const viewMemberProfileAction = 'member.viewProfile' as const;

export type ViewMemberProfileDeps = Pick<UseCaseDependencies, 'members' | 'cohorts' | 'storage'>;

export interface ViewMemberProfileInput {
  readonly memberId: string;
}

export type ViewMemberProfileOutput = MemberProfileOutput;

/** 승인 회원의 프로필 상세(연락처 포함). 승인되지 않은 회원은 존재 여부를 알리지 않고 NotFound. */
export function createViewMemberProfile(
  deps: ViewMemberProfileDeps,
): UseCase<ViewMemberProfileInput, ViewMemberProfileOutput> {
  return {
    action: viewMemberProfileAction,
    async execute(viewer, input) {
      authorize(viewer, viewMemberProfileAction);
      const member = await deps.members.findById(input.memberId);
      if (member === null || member.status !== 'approved') throw new NotFound('동문을 찾을 수 없습니다.');
      const labels = await loadCohortLabels(deps.cohorts);
      const urls = await loadPhotoUrls(deps.storage, [member]);
      return toMemberProfileOutput(member, labels, urls);
    },
  };
}
