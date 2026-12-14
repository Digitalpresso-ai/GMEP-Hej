import { PHOTO_CONTENT_TYPES, PHOTO_MESSAGES } from '@gmep-hej/contracts';
import { useState, type ChangeEvent } from 'react';
import { removeProfilePhoto, uploadProfilePhoto } from '../../api/application';
import { Avatar } from '../../components/avatar';
import { Button, buttonClass } from '../../components/button';
import { cx } from '../../components/cx';
import { FormError, FormNote } from '../../components/field';
import { useToast } from '../../components/toast';
import { FormPanel } from '../../forms/form-panel';
import { failureOf } from '../../forms/validation';
import { shrinkPhotoFile } from '../../lib/shrink-photo';

// 시안 shrink(file, 800): 프로필 사진은 긴 변 800px로 줄인다.
const PROFILE_PHOTO_LONG_EDGE = 800;

export type PhotoSectionProps = {
  name: string;
  photoUrl: string | null;
  /** 사진 주소는 승인 동문·관리자에게만 발급되므로, 승인 대기 중에는 올린 사진을 미리 볼 수 없다. */
  canView: boolean;
  onChange: (photoUrl: string | null) => void;
};

export function PhotoSection({ name, photoUrl, canView, onChange }: PhotoSectionProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function onPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // 같은 파일을 다시 골라도 change가 일어나도록 비운다.
    event.target.value = '';
    if (!file || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const shrunk = await shrinkPhotoFile(file, PROFILE_PHOTO_LONG_EDGE);
      if (shrunk === null) {
        // 줄인 뒤에도 규칙에 맞지 않으면 업로드 주소를 요청하지 않는다.
        setMessage(PHOTO_MESSAGES.fileRule);
        return;
      }
      const url = await uploadProfilePhoto(shrunk);
      onChange(url);
      toast(canView ? '사진을 바꿨습니다' : '사진을 올렸습니다. 승인 후 동문수첩에 보입니다');
    } catch (error) {
      const failure = failureOf(error);
      setMessage(failure.message ?? Object.values(failure.fields)[0] ?? null);
    } finally {
      setBusy(false);
    }
  }

  async function onRemove() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await removeProfilePhoto();
      onChange(null);
      toast('사진을 지웠습니다');
    } catch (error) {
      setMessage(failureOf(error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormPanel className="mt-4">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={name} photoUrl={photoUrl} size={76} />
        <div className="flex flex-wrap gap-2">
          {/* 파일 입력은 버튼 모양 라벨 안에 숨긴다. 입력이 포커스를 받으면 라벨에 포커스 표시를 그린다. */}
          <label
            className={cx(
              buttonClass({ variant: 'primary', size: 'sm' }),
              'focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-brick',
              busy ? 'pointer-events-none opacity-45' : 'cursor-pointer',
            )}
          >
            {busy ? '처리하는 중…' : photoUrl ? '사진 바꾸기' : '사진 올리기'}
            <input
              type="file"
              accept={PHOTO_CONTENT_TYPES.join(',')}
              className="sr-only"
              disabled={busy}
              onChange={(event) => void onPick(event)}
            />
          </label>
          {photoUrl ? (
            <Button size="sm" disabled={busy} onClick={() => void onRemove()}>
              사진 지우기
            </Button>
          ) : null}
        </div>
      </div>
      <FormError>{message}</FormError>
      <FormNote>
        JPG, PNG, WebP 사진을 올릴 수 있습니다.{' '}
        {canView ? '사진은 승인된 동문에게만 보입니다.' : '올린 사진은 운영진이 승인한 뒤 동문수첩에 보입니다.'}
      </FormNote>
    </FormPanel>
  );
}
