import { NotFound, Validation } from '../../../domain/errors';
import { memberOptionalFieldNames, pickOptionalFields, type Member, type MemberProfileFields } from '../../../domain/member';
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

export const updateOwnApplicationAction = 'member.updateOwnApplication' as const;

export type UpdateOwnApplicationDeps = Pick<UseCaseDependencies, 'members' | 'cohorts' | 'storage'>;

/** 이름·기수·선택 항목. 이메일·상태·관리자 여부·사진은 이 입력으로 바꿀 수 없다. */
export type UpdateOwnApplicationInput = MemberProfileFields;

export type UpdateOwnApplicationOutput = MyApplicationOutput;

/** 전체 교체. 입력에서 생략한 선택 항목은 값 없음으로 저장한다. */
export function createUpdateOwnApplication(
  deps: UpdateOwnApplicationDeps,
): UseCase<UpdateOwnApplicationInput, UpdateOwnApplicationOutput> {
  return {
    action: updateOwnApplicationAction,
    async execute(viewer, input) {
      authorize(viewer, updateOwnApplicationAction);
      const member = await deps.members.findById(viewerMemberId(viewer));
      if (member === null) throw new NotFound('신청서를 찾을 수 없습니다.');
      if ((await deps.cohorts.findById(input.cohortId)) === null) {
        throw new Validation(undefined, [{ path: 'cohortId', message: '기수를 다시 선택해 주세요.' }]);
      }

      const updated: Member = { ...member, name: input.name, cohortId: input.cohortId };
      for (const key of memberOptionalFieldNames) delete updated[key];
      Object.assign(updated, pickOptionalFields(input));
      await deps.members.save(updated);

      const labels = await loadCohortLabels(deps.cohorts);
      const urls = canViewPhotos(viewer) ? await loadPhotoUrls(deps.storage, [updated]) : new Map<string, string>();
      return toMyApplicationOutput(updated, labels, urls);
    },
  };
}
