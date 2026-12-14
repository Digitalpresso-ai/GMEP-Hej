import type { Cohort } from '@gmep-hej/contracts';
import { useCallback, useEffect, useState } from 'react';
import { listCohorts } from '../../api/cohorts';
import { SelectField, TextAreaField, TextField } from '../../components/field';
import { failureOf, isAbort, type FieldErrors } from '../../forms/validation';

/** 가입과 내 신청서 수정이 함께 쓰는 프로필 입력값. 입력 칸은 모두 문자열로 다룬다. */
export type ProfileValues = {
  name: string;
  cohortId: string;
  company: string;
  title: string;
  field: string;
  city: string;
  phone: string;
  link: string;
  bio: string;
  promo: string;
  offer: string;
};

export const EMPTY_PROFILE: ProfileValues = {
  name: '',
  cohortId: '',
  company: '',
  title: '',
  field: '',
  city: '',
  phone: '',
  link: '',
  bio: '',
  promo: '',
  offer: '',
};

export type CohortOptions = { cohorts: Cohort[]; loading: boolean; error: string | null; reload: () => void };

/** 기수 선택지를 불러온다. 실패하면 오류 문구와 다시 불러오기 함수를 준다. */
export function useCohorts(): CohortOptions {
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listCohorts(controller.signal).then(
      (list) => {
        setCohorts(list);
        setError(null);
        setLoading(false);
      },
      (cause: unknown) => {
        if (isAbort(cause) || controller.signal.aborted) return;
        setError(failureOf(cause).message);
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => {
    setLoading(true);
    setAttempt((n) => n + 1);
  }, []);
  return { cohorts, loading, error, reload };
}

export type ProfileFieldsProps = {
  values: ProfileValues;
  errors: FieldErrors;
  onChange: (name: keyof ProfileValues, value: string) => void;
  cohorts: CohortOptions;
};

/** 시안 가입 폼의 프로필 칸. 이름·기수는 필수, 나머지는 선택이다. */
export function ProfileFields({ values, errors, onChange, cohorts }: ProfileFieldsProps) {
  const text = (name: keyof ProfileValues) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) => onChange(name, event.target.value),
  });
  const cohortHint = cohorts.loading
    ? '기수 목록을 불러오는 중…'
    : cohorts.error
      ? '기수 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'
      : undefined;

  return (
    <>
      <TextField label="이름" required autoComplete="name" {...text('name')} />
      <SelectField label="기수" required hint={cohortHint} {...text('cohortId')}>
        <option value="">기수를 선택해 주세요</option>
        {cohorts.cohorts.map((cohort) => (
          <option key={cohort.id} value={cohort.id}>
            {cohort.label}
          </option>
        ))}
      </SelectField>
      <TextField label="회사" autoComplete="organization" {...text('company')} />
      <TextField label="직함" autoComplete="organization-title" {...text('title')} />
      <TextField label="분야" hint="예: 로봇, 바이오, 에너지" {...text('field')} />
      <TextField label="지역" hint="예: 서울, 대전" {...text('city')} />
      <TextField label="전화" type="tel" autoComplete="tel" {...text('phone')} />
      <TextField label="링크" type="url" inputMode="url" hint="https:// 로 시작하는 주소" {...text('link')} />
      <TextField label="한 줄 소개" wide hint="200자 이내" {...text('bio')} />
      <TextAreaField label="회사·제품 소개" wide hint="2000자 이내" {...text('promo')} />
      <TextAreaField label="협업 역량" wide hint="동문과 함께할 수 있는 일. 1000자 이내" {...text('offer')} />
    </>
  );
}
