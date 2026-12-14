import type { ActivityPhotoResponse } from '@gmep-hej/contracts';
import { useEffect, useRef } from 'react';
import { dotDate } from './photo-format';

export type PhotoLightboxProps = {
  /** 열려 있는 앨범의 사진들. null이면 닫혀 있다. */
  photos: readonly ActivityPhotoResponse[] | null;
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  onDelete: (photo: ActivityPhotoResponse) => void;
};

// 시안 #lb의 버튼: 높이·너비 44px, 모서리 8px, 어두운 테두리
const barButtonClass = 'min-h-11 min-w-11 rounded-lg border border-line bg-panel px-3 text-ink';

/**
 * 시안 #lb: 어두운 바탕의 사진 보기. 같은 앨범 안에서 이전·다음으로 넘기고 끝에서 처음으로 돌아간다.
 * 좌우 화살표 키로도 넘긴다. 테마와 상관없이 어둡게 보이도록 이 요소만 color-scheme을 dark로 두고 테마 토큰을 쓴다.
 */
export function PhotoLightbox({ photos, index, onIndexChange, onClose, onDelete }: PhotoLightboxProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = photos !== null && photos.length > 0;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const photo = open ? photos[index] : undefined;
  const step = (delta: number) => {
    if (!open) return;
    onIndexChange((index + delta + photos.length) % photos.length);
  };

  return (
    <dialog
      ref={ref}
      aria-label="사진 보기"
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') step(-1);
        if (event.key === 'ArrowRight') step(1);
      }}
      className="m-auto w-[min(1100px,calc(100vw-16px))] max-w-none rounded-[14px] border-[1.5px] border-soft bg-soft p-0 text-ink [color-scheme:dark] backdrop:bg-backdrop"
    >
      {open && photo ? (
        <>
          <div className="grid h-[min(72vh,760px)] place-items-center bg-bg">
            {photo.url ? (
              <img src={photo.url} alt={photo.caption ?? photo.eventName} className="max-h-full max-w-full object-contain" />
            ) : (
              <p className="text-mute">사진을 불러오지 못했습니다.</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <p className="mr-auto text-[15px]">
              {`${photo.eventName} · ${dotDate(photo.date)}${photo.caption ? ` — ${photo.caption}` : ''}  (${index + 1}/${photos.length})`}
            </p>
            {photo.canManage ? (
              <button type="button" className={barButtonClass} onClick={() => onDelete(photo)}>
                삭제
              </button>
            ) : null}
            <button type="button" className={barButtonClass} aria-label="이전 사진" onClick={() => step(-1)}>
              ←
            </button>
            <button type="button" className={barButtonClass} aria-label="다음 사진" onClick={() => step(1)}>
              →
            </button>
            <button type="button" className={barButtonClass} onClick={() => ref.current?.close()}>
              닫기
            </button>
          </div>
        </>
      ) : null}
    </dialog>
  );
}
