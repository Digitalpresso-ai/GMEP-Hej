import { signupRequestSchema } from '@gmep-hej/contracts';
import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { signup } from '../../api/auth';
import { ApiError } from '../../api/client';
import { Button } from '../../components/button';
import { FormActions, FormError, FormGrid, FormNote, TextField } from '../../components/field';
import { useToast } from '../../components/toast';
import { FormPanel } from '../../forms/form-panel';
import { failureOf, validate, type FieldErrors } from '../../forms/validation';
import { useSession } from '../../session/session';
import { EMPTY_PROFILE, ProfileFields, useCohorts, type ProfileValues } from './profile-fields';

export const DUPLICATE_EMAIL = '이미 가입한 이메일입니다. 로그인하거나 비밀번호 재설정을 이용해 주세요.';

type SignupValues = ProfileValues & { email: string; password: string; consent: boolean };

/** 가입 신청 폼. 성공하면 로그인 상태를 다시 조회하고, 가입 화면은 승인 대기 안내로 바뀐다. */
export function SignupForm() {
  const { refresh } = useSession();
  const toast = useToast();
  const cohorts = useCohorts();
  const [values, setValues] = useState<SignupValues>({ ...EMPTY_PROFILE, email: '', password: '', consent: false });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof SignupValues>(name: K, value: SignupValues[K]) =>
    setValues((prev) => ({ ...prev, [name]: value }));

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setMessage(null);
    const checked = validate(signupRequestSchema, values);
    if (!checked.ok) {
      setErrors(checked.errors);
      setMessage('입력 내용을 확인해 주세요.');
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      await signup(checked.data);
      toast('가입 신청을 보냈습니다');
      // 세션이 승인 대기로 바뀌면 가입 화면이 이 폼 대신 신청서 화면을 보여 준다.
      await refresh();
    } catch (error) {
      setSubmitting(false);
      if (error instanceof ApiError && error.code === 'conflict') {
        setErrors({ email: DUPLICATE_EMAIL });
        return;
      }
      const failure = failureOf(error);
      setErrors(failure.fields);
      setMessage(failure.message ?? '입력 내용을 확인해 주세요.');
    }
  }

  return (
    <FormPanel>
      <form noValidate aria-label="회원가입 신청" onSubmit={(event) => void onSubmit(event)}>
        <FormGrid>
          <ProfileFields values={values} errors={errors} onChange={set} cohorts={cohorts} />
          <TextField
            label="이메일"
            name="email"
            type="email"
            autoComplete="email"
            required
            hint="로그인 아이디로 씁니다."
            value={values.email}
            onChange={(event) => set('email', event.target.value)}
            error={errors.email}
          />
          <TextField
            label="비밀번호"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            hint="8자 이상 72자 이하"
            value={values.password}
            onChange={(event) => set('password', event.target.value)}
            error={errors.password}
          />
          <ConsentField checked={values.consent} onChange={(checked) => set('consent', checked)} error={errors.consent} />
        </FormGrid>
        <FormError>{message}</FormError>
        <FormActions>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? '신청하는 중…' : '가입 신청'}
          </Button>
        </FormActions>
      </form>
      <FormNote>
        이미 가입했다면{' '}
        <Link to="/login" className="font-semibold text-brick">
          로그인
        </Link>
        해 주세요.
      </FormNote>
    </FormPanel>
  );
}

type ConsentFieldProps = { checked: boolean; onChange: (checked: boolean) => void; error?: string };

/** 개인정보 수집·이용 동의. 안내문과 오류 문구를 체크박스 설명으로 연결한다. */
function ConsentField({ checked, onChange, error }: ConsentFieldProps) {
  const id = useId();
  const detailId = `${id}-detail`;
  const errorId = `${id}-error`;
  return (
    <div className="col-span-full rounded-lg border-[1.5px] border-line bg-soft px-3.5 py-3 text-[14px]">
      <div id={detailId} className="text-mute">
        <p className="font-semibold text-ink">개인정보 수집·이용 안내</p>
        <ul className="mt-1 list-disc pl-5">
          <li>수집 항목: 이름, 기수, 이메일, 비밀번호와 직접 입력한 회사·직함·분야·지역·전화·링크·소개·프로필 사진</li>
          <li>이용 목적: 동문 간 교류와 연락, 동문수첩 운영</li>
          <li>
            보유 기간: 탈퇴할 때까지. 탈퇴하면 계정, 프로필, 연락처, 프로필 사진, 관심 표시를 즉시 삭제합니다. 올린
            소식·Co-up·활동사진은 작성자 표시 없이 남고, 회비 납부 기록은 이름 없이 남습니다.
          </li>
          <li>공개 범위: 연락처·프로필·게시물은 운영진이 승인한 동문에게만 보입니다.</li>
          <li>동의하지 않을 수 있으며, 동의하지 않으면 가입할 수 없습니다.</li>
        </ul>
      </div>
      <div className="mt-2.5 flex items-center gap-2 font-semibold">
        <input
          id={id}
          type="checkbox"
          className="size-5 accent-brick"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${detailId} ${errorId}` : detailId}
        />
        <label htmlFor={id}>개인정보 수집·이용에 동의합니다*</label>
      </div>
      {error ? (
        <p id={errorId} className="mt-1 text-brick">
          {error}
        </p>
      ) : null}
    </div>
  );
}
