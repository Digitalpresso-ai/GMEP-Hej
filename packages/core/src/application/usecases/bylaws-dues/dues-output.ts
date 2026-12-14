import {
  defaultMonthlyDuesWon,
  duesSettingsOptionalFieldNames,
  type DuesSettings,
  type DuesSettingsFields,
} from '../../../domain/bylaws-dues/dues';

/** 회비 안내 설정. 관리자가 저장한 적이 없으면 월회비 기본값만 있고 updatedAt은 null이다. */
export interface DuesSettingsOutput extends DuesSettingsFields {
  readonly updatedAt: Date | null;
}

/** 저장자 ID는 내보내지 않는다. */
export function toDuesSettingsOutput(settings: DuesSettings | null): DuesSettingsOutput {
  if (settings === null) return { monthlyAmountWon: defaultMonthlyDuesWon, updatedAt: null };
  const output: DuesSettingsOutput = { monthlyAmountWon: settings.monthlyAmountWon, updatedAt: settings.updatedAt };
  for (const key of duesSettingsOptionalFieldNames) {
    const value = settings[key];
    if (value !== undefined) output[key] = value;
  }
  return output;
}
