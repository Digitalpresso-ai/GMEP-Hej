import { loginRequestSchema } from '@gmep-hej/contracts';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { login } from '../../api/auth';
import { ApiError } from '../../api/client';
import { Button, ButtonLink } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { FormActions, FormError, FormGrid, FormNote, TextField } from '../../components/field';
import { Page, PageHeader } from '../../components/layout';
import { useToast } from '../../components/toast';
import { FormPanel } from '../../forms/form-panel';
import { failureOf, validate, type FieldErrors } from '../../forms/validation';
import { useSession } from '../../session/session';

export const WRONG_CREDENTIALS = '이메일 또는 비밀번호가 맞지 않습니다.';

/** 로그인 뒤 돌아갈 경로. 접근 안내의 로그인 버튼이 state.from으로 넘긴다. 같은 사이트 경로만 받는다. */
export function returnPathOf(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from;
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) return '/members';
  if (from === '/login' || from.startsWith('/login?') || from === '/join' || from.startsWith('/reset-password')) {
    return '/members';
  }
  return from;
}

export function LoginView() {
  const { state } = useSession();
  return (
    <Page>
      <PageHeader title="로그인" description="가입할 때 적은 이메일과 비밀번호로 로그인합니다." />
      {state === 'loading' ? <EmptyState>로그인 정보를 확인하는 중…</EmptyState> : <LoginForm />}
    </Page>
  );
}

function LoginForm() {
  const { me, refresh } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const checked = validate(loginRequestSchema, { email, password });
    if (!checked.ok) {
      setErrors(checked.errors);
      setMessage(null);
      return;
    }
    setErrors({});
    setMessage(null);
    setSubmitting(true);
    try {
      const me = await login(checked.data);
      await refresh();
      toast(me.name ? `${me.name}님, 반갑습니다` : '로그인했습니다');
      navigate(returnPathOf(location.state), { replace: true });
    } catch (error) {
      setSubmitting(false);
      if (error instanceof ApiError && error.code === 'unauthenticated') {
        setMessage(WRONG_CREDENTIALS);
        return;
      }
      const failure = failureOf(error);
      setErrors(failure.fields);
      setMessage(failure.message);
    }
  }

  // 로그인에 성공한 뒤 이동하기 전까지는 submitting이 true로 남아 있어 이 안내가 잠깐 보이지 않는다.
  if (me.role !== 'anon' && !submitting) {
    return (
      <FormPanel>
        <p>{me.name ? `${me.name}님으로 로그인되어 있습니다.` : '이미 로그인되어 있습니다.'}</p>
        <FormActions>
          <ButtonLink to="/members" variant="primary">
            동문수첩 보기
          </ButtonLink>
        </FormActions>
      </FormPanel>
    );
  }

  return (
    <FormPanel>
      <form noValidate onSubmit={(event) => void onSubmit(event)} aria-label="로그인">
        <FormGrid>
          <TextField
            label="이메일"
            name="email"
            type="email"
            autoComplete="username"
            required
            wide
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={errors.email}
          />
          <TextField
            label="비밀번호"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            wide
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={errors.password}
          />
        </FormGrid>
        <FormError>{message}</FormError>
        <FormActions>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? '로그인하는 중…' : '로그인'}
          </Button>
        </FormActions>
      </form>
      <FormNote>
        비밀번호가 생각나지 않으면{' '}
        <Link to="/reset-password" className="font-semibold text-brick">
          비밀번호 재설정
        </Link>
        을 요청해 주세요. 아직 가입하지 않았다면{' '}
        <Link to="/join" className="font-semibold text-brick">
          회원가입
        </Link>
        부터 해 주세요.
      </FormNote>
    </FormPanel>
  );
}
