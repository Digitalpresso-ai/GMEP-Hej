import { changePasswordRequestSchema } from '@gmep-hej/contracts';
import { useState, type FormEvent } from 'react';
import { changePassword } from '../../api/auth';
import { Button } from '../../components/button';
import { FormActions, FormError, FormGrid, TextField } from '../../components/field';
import { useToast } from '../../components/toast';
import { FormPanel } from '../../forms/form-panel';
import { failureOf, validate, type FieldErrors } from '../../forms/validation';
import { PASSWORD_MISMATCH } from '../reset-password/reset-password-view';

const EMPTY = { currentPassword: '', newPassword: '', confirm: '' };

/** 현재 비밀번호를 확인하고 새 비밀번호로 바꾼다. 로그인 상태는 그대로 유지된다. */
export function PasswordSection() {
  const toast = useToast();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (name: keyof typeof EMPTY, value: string) => setValues((prev) => ({ ...prev, [name]: value }));

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setMessage(null);
    const checked = validate(changePasswordRequestSchema, values);
    const next: Record<string, string> = checked.ok ? {} : { ...checked.errors };
    if (!next.newPassword && values.confirm !== values.newPassword) next.confirm = PASSWORD_MISMATCH;
    setErrors(next);
    if (!checked.ok || Object.keys(next).length > 0) return;
    setSaving(true);
    try {
      await changePassword(checked.data);
      setValues(EMPTY);
      toast('비밀번호를 바꿨습니다');
    } catch (error) {
      const failure = failureOf(error);
      setErrors(failure.fields);
      setMessage(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormPanel className="mt-4">
      <form noValidate aria-label="비밀번호 변경" onSubmit={(event) => void onSubmit(event)}>
        <FormGrid>
          <TextField
            label="현재 비밀번호"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            wide
            value={values.currentPassword}
            onChange={(event) => set('currentPassword', event.target.value)}
            error={errors.currentPassword}
          />
          <TextField
            label="새 비밀번호"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            required
            hint="8자 이상 72자 이하"
            value={values.newPassword}
            onChange={(event) => set('newPassword', event.target.value)}
            error={errors.newPassword}
          />
          <TextField
            label="새 비밀번호 확인"
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
            value={values.confirm}
            onChange={(event) => set('confirm', event.target.value)}
            error={errors.confirm}
          />
        </FormGrid>
        <FormError>{message}</FormError>
        <FormActions>
          <Button type="submit" disabled={saving}>
            {saving ? '바꾸는 중…' : '비밀번호 바꾸기'}
          </Button>
        </FormActions>
      </form>
    </FormPanel>
  );
}
