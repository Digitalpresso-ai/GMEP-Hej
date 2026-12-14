import {
  duesSettingsOptionalFieldNames,
  hasDuesAccount,
  type DuesSettings,
  type DuesSettingsFields,
} from '../../../domain/bylaws-dues/dues';
import { Validation } from '../../../domain/errors';
import { authorize } from '../../../domain/policy';
import type { UseCase, UseCaseDependencies } from '../types';
import { viewerMemberId } from '../viewer-member-id';
import { toDuesSettingsOutput, type DuesSettingsOutput } from './dues-output';

export const updateDuesSettingsAction = 'admin.updateDuesSettings' as const;

export type UpdateDuesSettingsDeps = Pick<UseCaseDependencies, 'dues' | 'clock'>;

export type UpdateDuesSettingsInput = DuesSettingsFields;

export interface UpdateDuesSettingsOutput {
  readonly settings: DuesSettingsOutput;
  readonly hasAccount: boolean;
}

/** 전체 교체. 입력에 없는 선택 항목은 지워진다. */
export function createUpdateDuesSettings(
  deps: UpdateDuesSettingsDeps,
): UseCase<UpdateDuesSettingsInput, UpdateDuesSettingsOutput> {
  return {
    action: updateDuesSettingsAction,
    async execute(viewer, input) {
      authorize(viewer, updateDuesSettingsAction);
      if (!Number.isSafeInteger(input.monthlyAmountWon) || input.monthlyAmountWon < 0) {
        throw new Validation('입력 값을 확인해 주세요.', [
          { path: 'monthlyAmountWon', message: '월회비는 0원 이상의 정수로 입력해 주세요.' },
        ]);
      }
      const settings: DuesSettings = {
        monthlyAmountWon: input.monthlyAmountWon,
        updatedAt: deps.clock.now(),
        updatedBy: viewerMemberId(viewer),
      };
      for (const key of duesSettingsOptionalFieldNames) {
        const value = input[key];
        if (value !== undefined) settings[key] = value;
      }
      await deps.dues.saveSettings(settings);
      return { settings: toDuesSettingsOutput(settings), hasAccount: hasDuesAccount(settings) };
    },
  };
}
