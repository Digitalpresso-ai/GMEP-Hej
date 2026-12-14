import { PHOTO_MAX_FILES, PHOTO_MESSAGES, PHOTO_THUMBNAIL_LONG_EDGE, updatePhotoRequestSchema } from '@gmep-hej/contracts';
import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { uploadActivityPhoto, type PreparedPhoto } from '../../api/photos';
import { Button, buttonClass } from '../../components/button';
import { cx } from '../../components/cx';
import { Dialog } from '../../components/dialog';
import { FormActions, FormError, FormGrid, TextField } from '../../components/field';
import { failureOf, validate, type FieldErrors } from '../../forms/validation';
import { isUploadPhotoType, shrinkPhoto } from '../../lib/shrink-photo';
import { todayInSeoul } from './photo-format';

export type PhotoUploadDialogProps = {
  open: boolean;
  /** 같은 앨범에 모이도록 고를 수 있는 기존 행사명 */
  eventNames: readonly string[];
  onClose: () => void;
  /** 한 장이라도 등록되면 호출한다. done은 이번에 등록한 장수, finished는 고른 사진을 모두 올렸는지 */
  onUploaded: (result: { done: number; finished: boolean }) => void;
};

type Picked = { file: File; preview: string };

function pickFiles(list: FileList | readonly File[]): { picked: File[]; notice: string | null } {
  const files = [...list];
  const accepted = files.filter((file) => isUploadPhotoType(file.type));
  const rejected = files.filter((file) => !isUploadPhotoType(file.type));
  const notes: string[] = [];
  if (rejected.length > 0) notes.push(`${PHOTO_MESSAGES.fileRule} 제외한 파일: ${rejected.map((f) => f.name).join(', ')}`);
  if (accepted.length > PHOTO_MAX_FILES) notes.push(`한 번에 ${PHOTO_MAX_FILES}장까지 올릴 수 있어 앞의 ${PHOTO_MAX_FILES}장만 골랐습니다.`);
  return { picked: accepted.slice(0, PHOTO_MAX_FILES), notice: notes.length > 0 ? notes.join(' ') : null };
}

const emptyForm = () => ({ eventName: '', date: todayInSeoul(), caption: '' });

/** 시안 #dPhoto: 여러 장 올리기. 한 장씩 업로드 주소 요청 → 업로드 → 등록을 반복한다. */
export function PhotoUploadDialog({ open, ...rest }: PhotoUploadDialogProps) {
  // Dialog는 열려 있을 때만 내용을 그리므로, 열 때마다 입력·고른 사진이 비어 있는 폼으로 시작한다.
  return (
    <Dialog open={open} onClose={rest.onClose} title="사진 올리기">
      <UploadForm {...rest} />
    </Dialog>
  );
}

function UploadForm({ eventNames, onClose, onUploaded }: Omit<PhotoUploadDialogProps, 'open'>) {
  const listId = useId();
  const [form, setForm] = useState(emptyForm);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const shown = useRef<Picked[]>([]);

  // 미리보기 주소는 목록에서 빠지거나 화면이 사라질 때 해제한다.
  function replacePicked(next: Picked[]) {
    for (const p of shown.current) if (!next.includes(p)) URL.revokeObjectURL(p.preview);
    shown.current = next;
    setPicked(next);
  }

  useEffect(() => () => shown.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  const busy = progress !== null;
  const uniqueEventNames = useMemo(() => [...new Set(eventNames)], [eventNames]);

  function choose(list: FileList | readonly File[]) {
    const { picked: files, notice } = pickFiles(list);
    replacePicked(files.map((file) => ({ file, preview: URL.createObjectURL(file) })));
    setMessage(notice);
  }

  function onDrag(event: DragEvent<HTMLDivElement>, over: boolean) {
    event.preventDefault();
    setDragging(over);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const checked = validate(updatePhotoRequestSchema, form);
    setErrors(checked.ok ? {} : checked.errors);
    if (!checked.ok) return;
    if (picked.length === 0) {
      setMessage(PHOTO_MESSAGES.noFiles);
      return;
    }
    setMessage(null);

    // 올리기 전에 모두 줄여 보고, 줄인 뒤에도 규칙에 맞지 않는 사진이 있으면 한 장도 올리지 않는다.
    setProgress('사진 확인 중…');
    const prepared: PreparedPhoto[] = [];
    const invalid: string[] = [];
    for (const { file } of picked) {
      const result = await shrinkPhoto(file, { thumbnailLongEdge: PHOTO_THUMBNAIL_LONG_EDGE });
      if (result.ok) prepared.push({ original: result.photo, thumbnail: result.thumbnail });
      else invalid.push(file.name);
    }
    if (invalid.length > 0) {
      setProgress(null);
      setMessage(`${PHOTO_MESSAGES.fileRule} 확인할 사진: ${invalid.join(', ')}`);
      return;
    }

    let done = 0;
    try {
      for (const photo of prepared) {
        setProgress(`올리는 중 ${done + 1}/${prepared.length}`);
        await uploadActivityPhoto(photo, checked.data);
        done += 1;
      }
      setProgress(null);
      onUploaded({ done, finished: true });
    } catch (error) {
      const failure = failureOf(error);
      const reason = failure.message ?? Object.values(failure.fields)[0] ?? '';
      setProgress(null);
      setMessage((done > 0 ? `${done}장은 올렸지만 나머지는 실패했습니다. ` : '') + reason);
      if (done > 0) {
        // 다시 누르면 남은 사진만 올리도록 등록한 사진을 고른 목록에서 뺀다.
        replacePicked(shown.current.slice(done));
        onUploaded({ done, finished: false });
      }
    }
  }

  return (
    <form noValidate aria-label="사진 올리기" onSubmit={(event) => void onSubmit(event)}>
      <FormGrid>
        <TextField
          label="행사·모임 이름"
          required
          wide
          maxLength={60}
          list={listId}
          placeholder="예: 2026 송년 동문의 밤"
          value={form.eventName}
          error={errors.eventName}
          onChange={(event) => setForm({ ...form, eventName: event.target.value })}
        />
        <TextField
          label="날짜"
          required
          type="date"
          value={form.date}
          error={errors.date}
          onChange={(event) => setForm({ ...form, date: event.target.value })}
        />
        <TextField
          label="설명"
          maxLength={120}
          value={form.caption}
          error={errors.caption}
          onChange={(event) => setForm({ ...form, caption: event.target.value })}
        />
        <div
          data-testid="photo-drop"
          className={cx(
            'col-span-full rounded-xl border-2 border-dashed bg-panel p-[22px] text-center',
            dragging ? 'border-brick' : 'border-line',
          )}
          onDragEnter={(event) => onDrag(event, true)}
          onDragOver={(event) => onDrag(event, true)}
          onDragLeave={(event) => onDrag(event, false)}
          onDrop={(event) => {
            onDrag(event, false);
            choose(event.dataTransfer.files);
          }}
        >
          <p className="mb-2.5">사진을 끌어다 놓거나</p>
          <label className={cx(buttonClass(), 'cursor-pointer')}>
            파일 선택
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(event) => {
                if (event.target.files) choose(event.target.files);
                event.target.value = '';
              }}
            />
          </label>
          {picked.length > 0 ? (
            <ul aria-label="고른 사진" className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-1.5">
              {picked.map((p) => (
                <li key={p.preview}>
                  <img src={p.preview} alt={p.file.name} className="aspect-square w-full rounded-md object-cover" />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </FormGrid>
      <datalist id={listId}>
        {uniqueEventNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <FormError>{message}</FormError>
      <FormActions>
        <Button onClick={onClose} disabled={busy}>
          취소
        </Button>
        <Button type="submit" variant="primary" disabled={busy}>
          {progress ?? '올리기'}
        </Button>
      </FormActions>
    </form>
  );
}
