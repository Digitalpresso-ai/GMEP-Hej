import type { ActivityPhotoResponse, PhotoAlbumResponse } from '@gmep-hej/contracts';
import { useState } from 'react';
import { ApiError } from '../../api/client';
import { deletePhoto } from '../../api/photos';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/dialog';
import { EmptyState } from '../../components/empty-state';
import { FormActions, FormError } from '../../components/field';
import { PressedGroup } from '../../components/pressed-group';
import { useToast } from '../../components/toast';
import { failureOf } from '../../forms/validation';
import { dotDate } from './photo-format';
import { PhotoLightbox } from './photo-lightbox';

export const ALL_EVENTS = '전체';

export type PhotoGalleryProps = {
  albums: PhotoAlbumResponse[] | null;
  error: string | null;
  eventFilter: string;
  onEventFilterChange: (eventName: string) => void;
  onRetry: () => void;
  /** 삭제 뒤 목록을 다시 불러온다. */
  onChanged: () => void;
  /** 권한이 없다는 응답을 받으면 로그인 상태를 다시 조회한다. */
  onDenied: () => void;
};

type Opened = { photos: ActivityPhotoResponse[]; index: number };

/** 시안 #albums: 행사 칩, 앨범별 사진 격자, 라이트박스, 삭제 확인. */
export function PhotoGallery({ albums, error, eventFilter, onEventFilterChange, onRetry, onChanged, onDenied }: PhotoGalleryProps) {
  const toast = useToast();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [confirming, setConfirming] = useState<ActivityPhotoResponse | null>(null);

  if (albums === null) {
    return error ? (
      <div>
        <FormError>{error}</FormError>
        <FormActions>
          <Button onClick={onRetry}>다시 불러오기</Button>
        </FormActions>
      </div>
    ) : (
      <EmptyState>사진을 불러오는 중…</EmptyState>
    );
  }

  const shown = albums.filter((album) => eventFilter === ALL_EVENTS || album.eventName === eventFilter);
  const chips = [ALL_EVENTS, ...albums.map((album) => album.eventName)].map((value) => ({ value, label: value }));

  async function onConfirmDelete() {
    if (!confirming) return;
    const photo = confirming;
    setConfirming(null);
    try {
      await deletePhoto(photo.id);
      toast('삭제했습니다');
      onChanged();
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) onDenied();
      toast(failureOf(cause).message ?? '');
    }
  }

  return (
    <>
      {albums.length > 1 ? (
        <PressedGroup label="행사" options={chips} value={eventFilter} onChange={onEventFilterChange} />
      ) : null}
      {shown.length === 0 ? (
        <EmptyState>아직 올라온 사진이 없습니다. 첫 번째 활동 앨범을 만들어 주세요.</EmptyState>
      ) : (
        <div className="flex flex-col gap-9">
          {shown.map((album) => (
            <section key={album.eventName} aria-label={album.eventName}>
              <h3 className="text-[22px] font-extrabold">{album.eventName}</h3>
              <p className="mt-1 mb-3 text-[14px] text-mute">{`${dotDate(album.date)} · 사진 ${album.photos.length}장`}</p>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2">
                {album.photos.map((photo, index) => (
                  <li key={photo.id}>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      aria-label={photo.caption ?? album.eventName}
                      className="group relative block aspect-[4/3] w-full overflow-hidden rounded-lg border-0 bg-soft p-0"
                      onClick={() => setOpened({ photos: album.photos, index })}
                    >
                      {photo.thumbnailUrl ? (
                        <img
                          loading="lazy"
                          src={photo.thumbnailUrl}
                          alt=""
                          className="block h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                        />
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <PhotoLightbox
        photos={opened?.photos ?? null}
        index={opened?.index ?? 0}
        onIndexChange={(index) => setOpened((current) => (current ? { ...current, index } : current))}
        onClose={() => setOpened(null)}
        onDelete={(photo) => {
          setOpened(null);
          setConfirming(photo);
        }}
      />
      <ConfirmDialog
        open={confirming !== null}
        title="사진을 삭제할까요?"
        message={confirming ? `${confirming.eventName} 앨범에서 이 사진이 지워집니다.` : undefined}
        onConfirm={() => void onConfirmDelete()}
        onCancel={() => setConfirming(null)}
      />
    </>
  );
}
