import { updateMyApplicationRequestSchema, type MyApplicationResponse } from '@gmep-hej/contracts';
import { useEffect, useState, type FormEvent } from 'react';
import { getMyApplication, updateMyApplication } from '../../api/application';
import { ApiError } from '../../api/client';
import { Button } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { FormActions, FormError, FormGrid, FormNote } from '../../components/field';
import { SectionHeader } from '../../components/layout';
import { useToast } from '../../components/toast';
import { FormPanel } from '../../forms/form-panel';
import { failureOf, isAbort, validate, type FieldErrors } from '../../forms/validation';
import { useSession } from '../../session/session';
import { PasswordSection } from './password-section';
import { PhotoSection } from './photo-section';
import { ProfileFields, useCohorts, type ProfileValues } from './profile-fields';
import { WithdrawSection } from './withdraw-section';

function valuesOf(application: MyApplicationResponse): ProfileValues {
  return {
    name: application.name,
    cohortId: application.cohortId,
    company: application.company ?? '',
    title: application.title ?? '',
    field: application.field ?? '',
    city: application.city ?? '',
    phone: application.phone ?? '',
    link: application.link ?? '',
    bio: application.bio ?? '',
    promo: application.promo ?? '',
    offer: application.offer ?? '',
  };
}

/** 내 신청서: 프로필 수정, 프로필 사진, 비밀번호 변경, 탈퇴. 승인 대기·승인 동문·관리자가 쓴다. */
export function ApplicationEditor() {
  const { refresh } = useSession();
  const [application, setApplication] = useState<MyApplicationResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getMyApplication(controller.signal).then(
      (loaded) => {
        setApplication(loaded);
        setLoadError(null);
      },
      (cause: unknown) => {
        if (isAbort(cause) || controller.signal.aborted) return;
        // 세션이 끝났으면 로그인 상태를 다시 조회해 가입·로그인 안내로 바꾼다.
        if (cause instanceof ApiError && cause.code === 'unauthenticated') void refresh();
        setLoadError(failureOf(cause).message);
      },
    );
    return () => controller.abort();
  }, [attempt, refresh]);

  if (!application) {
    return loadError ? (
      <div>
        <FormError>{loadError}</FormError>
        <FormActions>
          <Button onClick={() => setAttempt((n) => n + 1)}>다시 불러오기</Button>
        </FormActions>
      </div>
    ) : (
      <EmptyState>신청서를 불러오는 중…</EmptyState>
    );
  }

  return (
    <div className="mt-[22px] flex flex-col gap-[clamp(28px,4vw,40px)]">
      <section aria-labelledby="my-profile">
        <SectionHeader title={<span id="my-profile">프로필</span>} />
        <ProfileForm application={application} onSaved={setApplication} />
      </section>
      <section aria-labelledby="my-photo">
        <SectionHeader title={<span id="my-photo">프로필 사진</span>} />
        <PhotoSection
          name={application.name}
          photoUrl={application.photoUrl}
          canView={application.status === 'approved'}
          onChange={(photoUrl) => setApplication((prev) => (prev ? { ...prev, photoUrl } : prev))}
        />
      </section>
      <section aria-labelledby="my-password">
        <SectionHeader title={<span id="my-password">비밀번호 변경</span>} />
        <PasswordSection />
      </section>
      <section aria-labelledby="my-withdraw">
        <SectionHeader title={<span id="my-withdraw">탈퇴</span>} />
        <WithdrawSection />
      </section>
    </div>
  );
}

type ProfileFormProps = {
  application: MyApplicationResponse;
  onSaved: (application: MyApplicationResponse) => void;
};

function ProfileForm({ application, onSaved }: ProfileFormProps) {
  const { refresh } = useSession();
  const toast = useToast();
  const cohorts = useCohorts();
  const [values, setValues] = useState<ProfileValues>(() => valuesOf(application));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setMessage(null);
    const checked = validate(updateMyApplicationRequestSchema, values);
    if (!checked.ok) {
      setErrors(checked.errors);
      setMessage('입력 내용을 확인해 주세요.');
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const saved = await updateMyApplication(checked.data);
      onSaved(saved);
      setValues(valuesOf(saved));
      toast('저장했습니다');
      // 머리 영역의 이름 표시가 바뀔 수 있으므로 로그인 상태를 다시 조회한다.
      void refresh();
    } catch (error) {
      const failure = failureOf(error);
      setErrors(failure.fields);
      setMessage(failure.message ?? '입력 내용을 확인해 주세요.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormPanel className="mt-4">
      <form noValidate aria-label="내 신청서" onSubmit={(event) => void onSubmit(event)}>
        <FormGrid>
          <ProfileFields
            values={values}
            errors={errors}
            onChange={(name, value) => setValues((prev) => ({ ...prev, [name]: value }))}
            cohorts={cohorts}
          />
        </FormGrid>
        <FormNote>가입 이메일 {application.email}은 로그인 아이디라 여기서 바꿀 수 없습니다.</FormNote>
        <FormError>{message}</FormError>
        <FormActions>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? '저장하는 중…' : '저장'}
          </Button>
        </FormActions>
      </form>
    </FormPanel>
  );
}
