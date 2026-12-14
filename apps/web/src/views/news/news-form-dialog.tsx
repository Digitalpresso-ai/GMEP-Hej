import { NEWS_LIMITS, newsInputSchema, type NewsItem, type NewsKind } from '@gmep-hej/contracts';
import { useState, type FormEvent } from 'react';
import { createNews, deleteNews, updateNews } from '../../api/news-coup';
import { Button } from '../../components/button';
import { ConfirmDialog, Dialog } from '../../components/dialog';
import { FormActions, FormGrid, SelectField, TextAreaField, TextField } from '../../components/field';
import { useToast } from '../../components/toast';
import { failureOf, validate, type FieldErrors } from '../../forms/validation';
import { newsKindText, todayInSeoul } from './news-labels';

type FormValues = {
  kind: NewsKind;
  title: string;
  source: string;
  date: string;
  amount: string;
  relatedMembers: string;
  url: string;
  summary: string;
};

function initialValues(item: NewsItem | null, kind: NewsKind): FormValues {
  return {
    kind: item?.kind ?? kind,
    title: item?.title ?? '',
    source: item?.source ?? '',
    date: item?.date ?? todayInSeoul(),
    amount: item?.amount ?? '',
    relatedMembers: item?.relatedMembers ?? '',
    url: item?.url ?? '',
    summary: item?.summary ?? '',
  };
}

export type NewsFormDialogProps = {
  open: boolean;
  /** 고칠 소식. null이면 새로 추가한다. */
  item: NewsItem | null;
  /** 새로 추가할 때의 종류(목록에서 고른 종류 칩) */
  defaultKind: NewsKind;
  onClose: () => void;
  /** 저장·삭제 뒤 목록을 다시 불러온다. */
  onChanged: () => void;
};

export function NewsFormDialog({ open, item, defaultKind, onClose, onChanged }: NewsFormDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title={item ? '소식 수정' : '소식 추가'}>
      {open ? (
        <NewsForm key={item?.id ?? 'new'} item={item} defaultKind={defaultKind} onClose={onClose} onChanged={onChanged} />
      ) : null}
    </Dialog>
  );
}

function NewsForm({ item, defaultKind, onClose, onChanged }: Omit<NewsFormDialogProps, 'open'>) {
  const toast = useToast();
  const [values, setValues] = useState(() => initialValues(item, defaultKind));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const text = newsKindText[values.kind];

  const set = (key: keyof FormValues) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    // 언론보도에는 금액 칸이 없으므로 보내지 않는다.
    const body = { ...values, amount: values.kind === 'investment' ? values.amount : '' };
    const checked = validate(newsInputSchema, body);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      if (item) await updateNews(item.id, body);
      else await createNews(body);
      toast('저장했습니다');
      onChanged();
      onClose();
    } catch (cause) {
      const failure = failureOf(cause);
      setErrors(failure.fields);
      if (failure.message) toast(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!item) return;
    setConfirming(false);
    setBusy(true);
    try {
      await deleteNews(item.id);
      toast('삭제했습니다');
      onChanged();
      onClose();
    } catch (cause) {
      toast(failureOf(cause).message ?? '삭제하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <FormGrid>
        <SelectField label="종류" required wide value={values.kind} onChange={set('kind')} error={errors.kind}>
          <option value="press">언론보도</option>
          <option value="investment">투자유치</option>
        </SelectField>
        <TextField
          label="제목"
          required
          wide
          maxLength={NEWS_LIMITS.title}
          placeholder={text.titlePlaceholder}
          value={values.title}
          onChange={set('title')}
          error={errors.title}
        />
        <TextField
          label={text.source}
          required
          maxLength={NEWS_LIMITS.source}
          placeholder={text.sourcePlaceholder}
          value={values.source}
          onChange={set('source')}
          error={errors.source}
        />
        <TextField label="날짜" required type="date" value={values.date} onChange={set('date')} error={errors.date} />
        {values.kind === 'investment' ? (
          <TextField
            label="투자 단계·금액"
            wide
            maxLength={NEWS_LIMITS.amount}
            placeholder="예: Pre-A 10억 원 (비공개면 비워 두기)"
            value={values.amount}
            onChange={set('amount')}
            error={errors.amount}
          />
        ) : null}
        <TextField
          label="관련 동문"
          wide
          maxLength={NEWS_LIMITS.relatedMembers}
          placeholder="예: 홍길동(○○테크)"
          value={values.relatedMembers}
          onChange={set('relatedMembers')}
          error={errors.relatedMembers}
        />
        <TextField
          label="링크"
          wide
          type="url"
          maxLength={NEWS_LIMITS.url}
          placeholder="https:// (기사·보도자료가 있으면)"
          value={values.url}
          onChange={set('url')}
          error={errors.url}
        />
        <TextAreaField
          label="요약"
          wide
          maxLength={NEWS_LIMITS.summary}
          value={values.summary}
          onChange={set('summary')}
          error={errors.summary}
        />
      </FormGrid>
      <FormActions>
        {item ? (
          <Button variant="danger" className="mr-auto" disabled={busy} onClick={() => setConfirming(true)}>
            삭제
          </Button>
        ) : null}
        <Button onClick={onClose}>취소</Button>
        <Button type="submit" variant="primary" disabled={busy}>
          저장
        </Button>
      </FormActions>
      <ConfirmDialog
        open={confirming}
        title="소식을 삭제할까요?"
        message={item?.title}
        onConfirm={() => void remove()}
        onCancel={() => setConfirming(false)}
      />
    </form>
  );
}
