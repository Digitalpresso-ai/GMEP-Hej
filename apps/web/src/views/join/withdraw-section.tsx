import { withdrawRequestSchema } from '@gmep-hej/contracts';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { withdraw } from '../../api/auth';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/dialog';
import { FormActions, FormError, FormGrid, TextField } from '../../components/field';
import { useToast } from '../../components/toast';
import { FormPanel } from '../../forms/form-panel';
import { failureOf, validate, type FieldErrors } from '../../forms/validation';
import { useSession } from '../../session/session';

/** 탈퇴하면 무엇이 지워지고 무엇이 남는지. 가입 동의문의 보유 기간 안내와 같은 내용이다. */
function WithdrawNotice() {
  return (
    <ul className="list-disc pl-5 text-[14px] text-mute">
      <li>
        바로 삭제: 로그인 계정, 프로필과 연락처, 프로필 사진, ‘함께하고 싶어요’ 관심 표시, 성과의 함께한 동문 표시
      </li>
      <li>작성자 표시 없이 남음: 올린 소식·Co-up·활동사진. ‘탈퇴한 동문’으로 표시되며, 지우려면 탈퇴 전에 직접 삭제해 주세요.</li>
      <li>이름 없이 남음: 회비 납부 기록(결산용)</li>
      <li>다시 가입하면 운영진 승인을 새로 받아야 합니다.</li>
    </ul>
  );
}

/** 현재 비밀번호로 본인을 확인하고, 확인 대화상자를 거쳐 탈퇴한다. 탈퇴 후에는 비로그인 홈으로 이동한다. */
export function WithdrawSection() {
  const { refresh } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setMessage(null);
    const checked = validate(withdrawRequestSchema, { currentPassword });
    setErrors(checked.ok ? {} : checked.errors);
    if (checked.ok) setConfirming(true);
  }

  async function onConfirm() {
    setConfirming(false);
    setBusy(true);
    try {
      await withdraw({ currentPassword });
    } catch (error) {
      const failure = failureOf(error);
      setErrors(failure.fields);
      setMessage(failure.message);
      setBusy(false);
      return;
    }
    await refresh();
    navigate('/', { replace: true });
    toast('탈퇴했습니다');
  }

  return (
    <FormPanel className="mt-4">
      <form noValidate aria-label="탈퇴" onSubmit={onSubmit}>
        <WithdrawNotice />
        <FormGrid className="mt-3">
          <TextField
            label="비밀번호"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            wide
            hint="본인 확인을 위해 지금 쓰는 비밀번호를 입력해 주세요."
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            error={errors.currentPassword}
          />
        </FormGrid>
        <FormError>{message}</FormError>
        <FormActions>
          <Button type="submit" variant="danger" disabled={busy}>
            {busy ? '탈퇴하는 중…' : '탈퇴하기'}
          </Button>
        </FormActions>
      </form>
      <ConfirmDialog
        open={confirming}
        title="동문회에서 탈퇴할까요?"
        message="내 정보가 동문수첩에서 바로 지워지고 되돌릴 수 없습니다. 다시 가입하면 승인을 새로 받아야 합니다."
        confirmLabel="탈퇴"
        onConfirm={() => void onConfirm()}
        onCancel={() => setConfirming(false)}
      />
    </FormPanel>
  );
}
