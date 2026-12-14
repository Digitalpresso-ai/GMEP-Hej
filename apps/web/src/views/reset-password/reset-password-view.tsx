import { passwordResetMailRequestSchema, passwordResetRequestSchema } from '@gmep-hej/contracts';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { requestPasswordResetMail, resetPassword } from '../../api/auth';
import { Button, ButtonLink } from '../../components/button';
import { FormActions, FormError, FormGrid, FormNote, TextField } from '../../components/field';
import { Page, PageHeader } from '../../components/layout';
import { FormPanel } from '../../forms/form-panel';
import { failureOf, validate, type FieldErrors } from '../../forms/validation';

export const MAIL_SENT_TITLE = '메일을 보냈습니다';
export const PASSWORD_MISMATCH = '새 비밀번호가 서로 다릅니다.';
export const RESET_DONE = '비밀번호를 바꿨습니다. 새 비밀번호로 로그인해 주세요.';

/**
 * 메일의 링크는 /reset-password?token_hash=... 로 들어온다.
 * 토큰이 없으면 재설정 메일 요청, 있으면 새 비밀번호 입력 화면을 보여 준다.
 */
export function ResetPasswordView() {
  const [params] = useSearchParams();
  const token = params.get('token_hash');
  return (
    <Page>
      <PageHeader
        title="비밀번호 재설정"
        description={
          token
            ? '새로 쓸 비밀번호를 입력해 주세요. 8자 이상 72자 이하로 정할 수 있습니다.'
            : '가입한 이메일로 재설정 링크를 보내 드립니다. 메일의 링크를 열면 새 비밀번호를 정할 수 있습니다.'
        }
      />
      {token ? <NewPasswordForm token={token} /> : <MailRequestForm />}
    </Page>
  );
}

function MailRequestForm() {
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const checked = validate(passwordResetMailRequestSchema, { email });
    setMessage(null);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      await requestPasswordResetMail(checked.data);
      setSent(true);
    } catch (error) {
      const failure = failureOf(error);
      setErrors(failure.fields);
      setMessage(failure.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    // 가입 여부를 드러내지 않도록 주소가 없어도 같은 안내를 보여 준다.
    return (
      <FormPanel>
        <h3 className="text-[22px] font-bold">{MAIL_SENT_TITLE}</h3>
        <p role="status" className="mt-2.5 text-mute">
          {email.trim()} 주소로 가입한 계정이 있으면 비밀번호 재설정 링크가 도착합니다. 메일함과 스팸함을 확인해
          주세요. 몇 분이 지나도 오지 않으면 주소를 확인하고 다시 요청해 주세요.
        </p>
        <FormActions>
          <Button onClick={() => setSent(false)}>다시 요청</Button>
          <ButtonLink to="/login" variant="primary">
            로그인으로
          </ButtonLink>
        </FormActions>
      </FormPanel>
    );
  }

  return (
    <FormPanel>
      <form noValidate aria-label="재설정 메일 요청" onSubmit={(event) => void onSubmit(event)}>
        <FormGrid>
          <TextField
            label="이메일"
            name="email"
            type="email"
            autoComplete="email"
            required
            wide
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={errors.email}
          />
        </FormGrid>
        <FormError>{message}</FormError>
        <FormActions>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? '보내는 중…' : '재설정 메일 보내기'}
          </Button>
        </FormActions>
      </form>
      <FormNote>
        비밀번호가 생각났다면{' '}
        <Link to="/login" className="font-semibold text-brick">
          로그인
        </Link>
        으로 돌아가세요.
      </FormNote>
    </FormPanel>
  );
}

function NewPasswordForm({ token }: { token: string }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setMessage(null);
    const checked = validate(passwordResetRequestSchema, { token, newPassword });
    const next: Record<string, string> = checked.ok ? {} : { ...checked.errors };
    if (!next.newPassword && confirm !== newPassword) next.confirm = PASSWORD_MISMATCH;
    if (next.token) {
      setMessage('재설정 링크가 올바르지 않습니다. 재설정 메일을 다시 요청해 주세요.');
      delete next.token;
    }
    setErrors(next);
    if (!checked.ok || Object.keys(next).length > 0) return;
    setSubmitting(true);
    try {
      await resetPassword(checked.data);
      setDone(true);
    } catch (error) {
      const failure = failureOf(error);
      const { token: tokenError, ...fields } = failure.fields;
      setErrors(fields);
      setMessage(
        tokenError || failure.message
          ? `${tokenError ?? failure.message} 링크가 만료되었다면 재설정 메일을 다시 요청해 주세요.`
          : null,
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <FormPanel>
        <p role="status">{RESET_DONE}</p>
        <FormActions>
          <ButtonLink to="/login" variant="primary">
            로그인하기
          </ButtonLink>
        </FormActions>
      </FormPanel>
    );
  }

  return (
    <FormPanel>
      <form noValidate aria-label="새 비밀번호 설정" onSubmit={(event) => void onSubmit(event)}>
        <FormGrid>
          <TextField
            label="새 비밀번호"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            required
            wide
            hint="8자 이상 72자 이하"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            error={errors.newPassword}
          />
          <TextField
            label="새 비밀번호 확인"
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
            wide
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            error={errors.confirm}
          />
        </FormGrid>
        <FormError>{message}</FormError>
        <FormActions>
          <ButtonLink to="/reset-password">메일 다시 요청</ButtonLink>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? '바꾸는 중…' : '비밀번호 바꾸기'}
          </Button>
        </FormActions>
      </form>
    </FormPanel>
  );
}
