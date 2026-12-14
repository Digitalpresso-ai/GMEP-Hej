import {
  COUP_LIMITS,
  coupInputSchema,
  PHOTO_MESSAGES,
  type CoupAchievement,
  type CoupCategory,
  type CoupInput,
  type CoupKind,
  type CoupOpportunity,
  type CoupRecruitStatus,
} from '@gmep-hej/contracts';
import { useState, type FormEvent } from 'react';
import { createCoup, deleteCoup, updateCoup, uploadCoupPhoto } from '../../api/news-coup';
import { Button } from '../../components/button';
import { ConfirmDialog, Dialog } from '../../components/dialog';
import { FormActions, FormGrid, FormNote, SelectField, TextAreaField, TextField } from '../../components/field';
import { PressedGroup } from '../../components/pressed-group';
import { useToast } from '../../components/toast';
import { failureOf, validate, type FieldErrors } from '../../forms/validation';
import { shrinkPhotoFile } from '../../lib/shrink-photo';
import { useSession } from '../../session/session';
import { todayInSeoul } from '../news/news-labels';
import { coupCategoryLabels, coupCategoryOrder, recruitStatusLabels } from './coup-labels';
import { PartnerPicker } from './partner-picker';

// 시안 shrink(file, 1600): 성과 대표 사진은 긴 변 1600px로 줄인다.
const COUP_PHOTO_LONG_EDGE = 1600;

const kindOptions = [
  { value: 'opportunity' as const, label: '함께할 기회' },
  { value: 'achievement' as const, label: '함께 해낸 성과' },
];

type Values = {
  title: string;
  description: string;
  url: string;
  category: CoupCategory;
  recruitStatus: CoupRecruitStatus;
  partnerWanted: string;
  program: string;
  deadline: string;
  ourRole: string;
  budget: string;
  result: string;
  date: string;
  partnerMemberIds: string[];
  externalPartners: string;
};

function initialValues(post: CoupOpportunity | CoupAchievement | null, me: string | undefined): Values {
  const opp = post?.kind === 'opportunity' ? post : null;
  const done = post?.kind === 'achievement' ? post : null;
  return {
    title: post?.title ?? '',
    description: post?.description ?? '',
    url: post?.url ?? '',
    category: opp?.category ?? 'government_support',
    recruitStatus: opp?.recruitStatus ?? 'open',
    partnerWanted: opp?.partnerWanted ?? '',
    program: opp?.program ?? '',
    deadline: opp?.deadline ?? '',
    ourRole: opp?.ourRole ?? '',
    budget: opp?.budget ?? '',
    result: done?.result ?? '',
    date: done?.date ?? todayInSeoul(),
    // 새 성과는 시안처럼 쓰는 사람을 함께한 동문으로 미리 고른다.
    partnerMemberIds: done ? done.partners.map((p) => p.id) : me ? [me] : [],
    externalPartners: done?.externalPartners ?? '',
  };
}

function toBody(kind: CoupKind, v: Values): CoupInput {
  if (kind === 'opportunity') {
    return {
      kind,
      title: v.title,
      category: v.category,
      recruitStatus: v.recruitStatus,
      partnerWanted: v.partnerWanted,
      program: v.program,
      deadline: v.deadline,
      ourRole: v.ourRole,
      budget: v.budget,
      description: v.description,
      url: v.url,
    };
  }
  return {
    kind,
    title: v.title,
    result: v.result,
    date: v.date,
    partnerMemberIds: v.partnerMemberIds,
    externalPartners: v.externalPartners,
    description: v.description,
    url: v.url,
  };
}

export type CoupFormDialogProps = {
  open: boolean;
  /** 고칠 글. null이면 새로 올린다. */
  post: CoupOpportunity | CoupAchievement | null;
  /** 새로 올릴 때의 구분(목록에서 보고 있던 구분) */
  defaultKind: CoupKind;
  onClose: () => void;
  /** 저장·삭제 뒤 그 구분의 목록을 다시 불러온다. */
  onChanged: (kind: CoupKind) => void;
};

export function CoupFormDialog({ open, post, defaultKind, onClose, onChanged }: CoupFormDialogProps) {
  // 폼에서 고른 구분. 닫으면 지워서 다음에 열 때는 보고 있던 구분(defaultKind)으로 시작한다.
  const [chosen, setChosen] = useState<CoupKind | null>(null);
  const shownKind = post?.kind ?? chosen ?? defaultKind;
  const title = post ? 'Co-up 수정' : shownKind === 'opportunity' ? '파트너 찾기 올리기' : '함께 해낸 성과 공유하기';
  const close = () => {
    setChosen(null);
    onClose();
  };
  return (
    <Dialog open={open} onClose={close} title={title}>
      {open ? (
        <CoupForm
          key={post?.id ?? `new-${defaultKind}`}
          post={post}
          defaultKind={defaultKind}
          onKindChange={setChosen}
          onClose={close}
          onChanged={onChanged}
        />
      ) : null}
    </Dialog>
  );
}

type CoupFormProps = Omit<CoupFormDialogProps, 'open'> & { onKindChange: (kind: CoupKind) => void };

function CoupForm({ post, defaultKind, onKindChange, onClose, onChanged }: CoupFormProps) {
  const toast = useToast();
  const { me } = useSession();
  const [kind, setKind] = useState<CoupKind>(post?.kind ?? defaultKind);
  const [values, setValues] = useState(() => initialValues(post, me.memberId));
  const [photo, setPhoto] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const seek = kind === 'opportunity';

  const set = (key: Exclude<keyof Values, 'partnerMemberIds'>) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));

  function changeKind(next: CoupKind) {
    // 시안: 고칠 때는 구분을 바꿀 수 없다.
    if (post) return;
    setKind(next);
    onKindChange(next);
    setErrors({});
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = toBody(kind, values);
    const checked = validate(coupInputSchema, body);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const shrunk = kind === 'achievement' && photo ? await shrinkPhotoFile(photo, COUP_PHOTO_LONG_EDGE) : undefined;
      if (shrunk === null) {
        // 줄인 뒤에도 규칙에 맞지 않으면 업로드 주소를 요청하지 않는다.
        setErrors({ photo: PHOTO_MESSAGES.fileRule });
        return;
      }
      const sent = shrunk ? { ...body, photoPath: await uploadCoupPhoto(shrunk) } : body;
      if (post) await updateCoup(post.id, sent);
      else await createCoup(sent);
      toast('올렸습니다');
      onChanged(kind);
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
    if (!post) return;
    setConfirming(false);
    setBusy(true);
    try {
      await deleteCoup(post.id);
      toast('삭제했습니다');
      onChanged(post.kind);
      onClose();
    } catch (cause) {
      toast(failureOf(cause).message ?? '삭제하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <PressedGroup
        label="글 종류"
        variant="segmented"
        options={post ? kindOptions.filter((option) => option.value === post.kind) : kindOptions}
        value={kind}
        onChange={changeKind}
      />
      <FormGrid>
        {seek ? (
          <>
            <SelectField label="사업 유형" required value={values.category} onChange={set('category')} error={errors.category}>
              {coupCategoryOrder.map((category) => (
                <option key={category} value={category}>
                  {coupCategoryLabels[category]}
                </option>
              ))}
            </SelectField>
            <SelectField label="모집 상태" value={values.recruitStatus} onChange={set('recruitStatus')} error={errors.recruitStatus}>
              {(['open', 'formed', 'closed'] as const).map((status) => (
                <option key={status} value={status}>
                  {recruitStatusLabels[status]}
                </option>
              ))}
            </SelectField>
          </>
        ) : null}
        <TextField
          label={seek ? '사업·과제명' : '무엇을 함께 했나요'}
          required
          wide
          maxLength={COUP_LIMITS.title}
          placeholder={seek ? '예: 2027 산업기술 R&D 컨소시엄 — 건설현장 AI 안전관리' : '예: ○○사·△△사 R&D 컨소시엄 선정'}
          value={values.title}
          onChange={set('title')}
          error={errors.title}
        />
        {seek ? (
          <>
            <TextField
              label="주관·발주기관·행사명"
              maxLength={COUP_LIMITS.program}
              placeholder="예: 중소벤처기업부, LH, KOTRA, CES 2027 한국관"
              value={values.program}
              onChange={set('program')}
              error={errors.program}
            />
            <TextField label="신청·제안 마감" type="date" value={values.deadline} onChange={set('deadline')} error={errors.deadline} />
            <TextAreaField
              label="찾는 파트너·역할"
              required
              wide
              maxLength={COUP_LIMITS.partnerWanted}
              placeholder="예: 컨소시엄 참여기업 1곳 — 하드웨어(센서) 제작 가능 기업, 2027년 3월 협약 가능"
              value={values.partnerWanted}
              onChange={set('partnerWanted')}
              error={errors.partnerWanted}
            />
            <TextField
              label="우리 쪽 역할"
              wide
              maxLength={COUP_LIMITS.ourRole}
              placeholder="예: 주관기관, AI 플랫폼 개발 담당"
              value={values.ourRole}
              onChange={set('ourRole')}
              error={errors.ourRole}
            />
            <TextField
              label="사업 규모"
              maxLength={COUP_LIMITS.budget}
              placeholder="예: 총 사업비 6억, 2년"
              value={values.budget}
              onChange={set('budget')}
              error={errors.budget}
            />
          </>
        ) : (
          <>
            <TextField
              label="성과 한 줄"
              required
              maxLength={COUP_LIMITS.result}
              placeholder="예: 컨소시엄 R&D 선정, 6억"
              value={values.result}
              onChange={set('result')}
              error={errors.result}
            />
            <TextField label="날짜" required type="date" value={values.date} onChange={set('date')} error={errors.date} />
            <PartnerPicker
              selected={values.partnerMemberIds}
              onChange={(ids) => setValues((current) => ({ ...current, partnerMemberIds: ids }))}
              error={errors.partnerMemberIds}
            />
            <TextField
              label="함께한 외부 기관"
              wide
              maxLength={COUP_LIMITS.externalPartners}
              placeholder="예: ○○대학교 산학협력단"
              value={values.externalPartners}
              onChange={set('externalPartners')}
              error={errors.externalPartners}
            />
          </>
        )}
        <TextAreaField
          label={seek ? '상세 내용' : '이야기'}
          wide
          maxLength={COUP_LIMITS.description}
          placeholder={seek ? '사업 개요, 일정, 참여 조건, 역할 분담 계획 등' : '어떻게 Co-up이 시작됐고 각자 무엇을 맡았는지'}
          value={values.description}
          onChange={set('description')}
          error={errors.description}
        />
        <TextField
          label={seek ? '공고 링크' : '관련 링크'}
          wide
          type="url"
          maxLength={COUP_LIMITS.url}
          placeholder="https://"
          value={values.url}
          onChange={set('url')}
          error={errors.url}
        />
        {seek ? null : (
          <TextField
            label="대표 사진"
            wide
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
            error={errors.photo ?? errors.photoPath}
          />
        )}
      </FormGrid>
      {seek ? (
        <FormNote>
          관심 있는 동문이 ‘함께하고 싶어요’를 누르면 이 글에 이름이 표시되고, 글쓴이는 프로필에서 연락처를 볼 수 있습니다.
        </FormNote>
      ) : null}
      <FormActions>
        {post ? (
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
        title="Co-up을 삭제할까요?"
        message={post?.title}
        onConfirm={() => void remove()}
        onCancel={() => setConfirming(false)}
      />
    </form>
  );
}
