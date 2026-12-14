import { NotFound } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';
import {
  canViewPhotos,
  loadCohortLabels,
  loadPhotoUrls,
  toMyApplicationOutput,
  type MyApplicationOutput,
} from './member-output';

export const viewOwnApplicationAction = 'member.viewOwnApplication' as const;

export type ViewOwnApplicationDeps = Pick<UseCaseDependencies, 'members' | 'cohorts' | 'storage'>;

export type ViewOwnApplicationOutput = MyApplicationOutput;

/** 본인 신청서. 승인 대기·반려 회원에게는 본인 사진이어도 조회 주소를 발급하지 않는다(photoUrl null). */
export function createViewOwnApplication(deps: ViewOwnApplicationDeps): UseCase<void, ViewOwnApplicationOutput> {
  return {
    action: viewOwnApplicationAction,
    async execute(viewer) {
      authorize(viewer, viewOwnApplicationAction);
      const member = await deps.members.findById(viewerMemberId(viewer));
      if (member === null) throw new NotFound('신청서를 찾을 수 없습니다.');
      const labels = await loadCohortLabels(deps.cohorts);
      const urls = canViewPhotos(viewer) ? await loadPhotoUrls(deps.storage, [member]) : new Map<string, string>();
      return toMyApplicationOutput(member, labels, urls);
    },
  };
}
