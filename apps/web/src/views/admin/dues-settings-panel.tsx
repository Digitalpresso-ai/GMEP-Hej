import { updateDuesSettingsRequestSchema, type DuesSettings } from '@gmep-hej/contracts';
import { useState, type FormEvent } from 'react';
import { getDues, updateDuesSettings } from '../../api/bylaws-dues';
import { ApiError } from '../../api/client';
import { Button } from '../../components/button';
import { FormError, FormGrid, TextAreaField, TextField } from '../../components/field';
import { SectionHeader } from '../../components/layout';
import { useToast } from '../../components/toast';
import { failureOf, validate, type FieldErrors } from '../../forms/validation';
import { useSession } from '../../session/session';
import { formatWon, parseWonInput } from '../dues/dues-format';
import { useAdminLoad } from './admin-load';
import { LoadState } from './admin-load-state';

type FormValues = {
  monthlyAmount: string;
  dueDescription: string;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  depositorNameRule: string;
  notice: string;
};

function toFormValues(settings: DuesSettings): FormValues {
  return {
    monthlyAmount: formatWon(settings.monthlyAmountWon),
    dueDescription: settings.dueDescription ?? '',
    bankName: settings.bankName ?? '',
    accountHolder: settings.accountHolder ?? '',
    accountNumber: settings.accountNumber ?? '',
    depositorNameRule: settings.depositorNameRule ?? '',
    notice: settings.notice ?? '',
  };
}

/** 시안 관리 화면 '회비 안내 설정'. 저장하면 승인된 동문의 회비 화면에 표시된다. */
export function DuesSettingsPanel() {
  // 회비 화면과 같은 응답에서 현재 설정을 읽는다.
  const { data, error, reload } = useAdminLoad(getDues, []);
  if (!data) {
    return (
      <section aria-label="회비 안내 설정">
        <SectionHeader title="회비 안내 설정" />
        <LoadState error={error} onRetry={reload} />
      </section>
    );
  }
  return <DuesSettingsForm initial={data.settings} />;
}

function DuesSettingsForm({ initial }: { initial: DuesSettings }) {
  const toast = useToast();
  const { refresh } = useSession();
  const [form, setValues] = useState<FormValues>(() => toFormValues(initial));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof FormValues) => (event: { target: { value: string } }) =>
    setValues({ ...form, [key]: event.target.value });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const amount = parseWonInput(form.monthlyAmount);
    const checked = validate(updateDuesSettingsRequestSchema, {
      monthlyAmountWon: amount ?? -1,
      dueDescription: form.dueDescription,
      bankName: form.bankName,
      accountHolder: form.accountHolder,
      accountNumber: form.accountNumber,
      depositorNameRule: form.depositorNameRule,
      notice: form.notice,
    });
    if (!checked.ok) {
      const { monthlyAmountWon, ...others } = checked.errors;
      setErrors({ ...others, ...(monthlyAmountWon ? { monthlyAmount: monthlyAmountWon } : {}) });
      setMessage(null);
      return;
    }
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      const saved = await updateDuesSettings(checked.data);
      setValues(toFormValues(saved.settings));
      toast('회비 안내를 저장했습니다');
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
      const failure = failureOf(cause);
      const { monthlyAmountWon, ...others } = failure.fields;
      setErrors({ ...others, ...(monthlyAmountWon ? { monthlyAmount: monthlyAmountWon } : {}) });
      setMessage(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="회비 안내 설정">
      <SectionHeader title="회비 안내 설정" />
      <form className="mt-3" noValidate onSubmit={(event) => void submit(event)}>
        <FormGrid>
          <TextField
            label="월회비"
            required
            maxLength={20}
            inputMode="numeric"
            placeholder="예: 50,000원"
            value={form.monthlyAmount}
            onChange={set('monthlyAmount')}
            error={errors.monthlyAmount}
          />
          <TextField
            label="납부일"
            maxLength={30}
            placeholder="예: 매월 10일까지"
            value={form.dueDescription}
            onChange={set('dueDescription')}
            error={errors.dueDescription}
          />
          <TextField label="은행" maxLength={20} value={form.bankName} onChange={set('bankName')} error={errors.bankName} />
          <TextField
            label="예금주"
            maxLength={30}
            placeholder="예: GMEP Hej 동문회(총무 ○○○)"
            value={form.accountHolder}
            onChange={set('accountHolder')}
            error={errors.accountHolder}
          />
          <TextField
            label="계좌번호"
            wide
            maxLength={40}
            inputMode="numeric"
            value={form.accountNumber}
            onChange={set('accountNumber')}
            error={errors.accountNumber}
            hint="은행·예금주·계좌번호를 모두 넣으면 회비 화면에 계좌가 안내됩니다. 계좌 개설 전에는 셋 다 비워 두세요."
          />
          <TextField
            label="입금자명 규칙"
            wide
            maxLength={60}
            placeholder="예: 이름+회사"
            value={form.depositorNameRule}
            onChange={set('depositorNameRule')}
            error={errors.depositorNameRule}
          />
          <TextAreaField
            label="안내 문구"
            wide
            maxLength={300}
            placeholder="예: 신규 가입자는 승인 후 한 달 안에 납부"
            value={form.notice}
            onChange={set('notice')}
            error={errors.notice}
          />
          <div className="col-span-full">
            <Button type="submit" variant="primary" disabled={busy}>
              회비 안내 저장
            </Button>{' '}
            <span className="text-[13px] text-mute">승인된 동문의 회비 탭에 표시됩니다.</span>
          </div>
        </FormGrid>
        <FormError>{message}</FormError>
      </form>
    </section>
  );
}

