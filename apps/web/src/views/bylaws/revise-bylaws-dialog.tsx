import { reviseBylawsRequestSchema, type BylawsResponse } from '@gmep-hej/contracts';
import { useState } from 'react';
import { reviseBylaws } from '../../api/bylaws-dues';
import { ApiError } from '../../api/client';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { FormActions, FormError } from '../../components/field';
import { useToast } from '../../components/toast';
import { failureOf, validate, type FieldErrors } from '../../forms/validation';
import { useSession } from '../../session/session';

export type ReviseBylawsDialogProps = {
  open: boolean;
  /** 지금 보고 있는 판. 없으면 1판을 만든다. */
  current: BylawsResponse | null;
  onClose: () => void;
  onSaved: (bylaws: BylawsResponse) => void;
};

const inputClass = 'min-h-11 w-full rounded-lg border-[1.5px] border-line bg-panel px-3 aria-invalid:border-brick';

/** 시안 #lawEdit: 정관 전문과 제정·개정 내역을 받아 새 판으로 저장한다(관리자 전용). */
export function ReviseBylawsDialog({ open, current, onClose, onSaved }: ReviseBylawsDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title="정관 입력·개정" className="w-[min(860px,calc(100vw-24px))]">
      {/* Dialog는 열려 있을 때만 내용을 그리므로, 열 때마다 지금 판의 본문으로 입력 칸을 채운다. */}
      <ReviseBylawsForm current={current} onClose={onClose} onSaved={onSaved} />
    </Dialog>
  );
}

function ReviseBylawsForm({ current, onClose, onSaved }: Omit<ReviseBylawsDialogProps, 'open'>) {
  const toast = useToast();
  const { refresh } = useSession();
  const [text, setText] = useState(current?.text ?? '');
  const [note, setNote] = useState(current?.revisionNote ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const checked = validate(reviseBylawsRequestSchema, { text, revisionNote: note, baseVersion: current?.version ?? 0 });
    if (!checked.ok) {
      setErrors(checked.errors);
      setMessage(null);
      return;
    }
    setBusy(true);
    try {
      const saved = await reviseBylaws(checked.data);
      onSaved(saved);
      toast('정관을 저장했습니다');
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
      const failure = failureOf(cause);
      setErrors(failure.fields);
      setMessage(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="text-mute">
        정관 전문을 그대로 붙여넣으세요. ‘제1장 총칙’, ‘제1조(명칭)’ 형식 줄을 기준으로 장·조가 자동으로 나뉩니다.
      </p>
      <div className="my-[18px] flex flex-col gap-1">
        <input
          className={inputClass}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="제정·개정 내역 (예: 2026.12.14 제정)"
          aria-label="제정 개정 내역"
          maxLength={100}
          aria-invalid={errors.revisionNote ? true : undefined}
        />
        {errors.revisionNote ? <span className="text-[14px] text-brick">{errors.revisionNote}</span> : null}
      </div>
      <textarea
        className="min-h-[380px] w-full rounded-lg border-[1.5px] border-line bg-panel p-3.5 text-[15px] leading-[1.6] aria-invalid:border-brick"
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label="정관 전문"
        aria-invalid={errors.text ? true : undefined}
      />
      {errors.text ? <span className="text-[14px] text-brick">{errors.text}</span> : null}
      <FormError>{message}</FormError>
      <FormActions>
        <Button onClick={onClose}>취소</Button>
        <Button variant="primary" disabled={busy} onClick={() => void save()}>
          저장
        </Button>
      </FormActions>
    </>
  );
}
