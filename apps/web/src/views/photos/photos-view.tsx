import type { PhotoAlbumResponse } from '@gmep-hej/contracts';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { listPhotoAlbums } from '../../api/photos';
import { Button } from '../../components/button';
import { Page, PageHeader } from '../../components/layout';
import { useToast } from '../../components/toast';
import { failureOf, isAbort } from '../../forms/validation';
import { isMemberRole, useSession } from '../../session/session';
import { AccessGate } from '../../shell/access-gate';
import { ALL_EVENTS, PhotoGallery } from './photo-gallery';
import { PhotoUploadDialog } from './photo-upload-dialog';

export function PhotosView() {
  const { me } = useSession();
  const [uploading, setUploading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  return (
    <Page>
      <PageHeader
        title="활동사진"
        description="행사·모임별 앨범으로 정리됩니다. 사진을 올릴 때 행사명을 같게 적으면 같은 앨범에 모입니다."
        actions={
          isMemberRole(me) ? (
            <Button variant="primary" onClick={() => setUploading(true)}>
              사진 올리기
            </Button>
          ) : null
        }
      />
      <AccessGate area="photos">
        <PhotoAlbums attempt={attempt} reload={reload} uploading={uploading} onUploadingChange={setUploading} />
      </AccessGate>
    </Page>
  );
}

type PhotoAlbumsProps = {
  attempt: number;
  reload: () => void;
  uploading: boolean;
  onUploadingChange: (open: boolean) => void;
};

function PhotoAlbums({ attempt, reload, uploading, onUploadingChange }: PhotoAlbumsProps) {
  const { refresh } = useSession();
  const toast = useToast();
  const [albums, setAlbums] = useState<PhotoAlbumResponse[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [eventFilter, setEventFilter] = useState(ALL_EVENTS);

  useEffect(() => {
    const controller = new AbortController();
    listPhotoAlbums(controller.signal).then(
      (list) => {
        setAlbums(list);
        setError(null);
        // 고른 행사의 앨범이 없어졌으면 전체로 돌아간다.
        setEventFilter((current) => (list.some((album) => album.eventName === current) ? current : ALL_EVENTS));
      },
      (cause: unknown) => {
        if (isAbort(cause) || controller.signal.aborted) return;
        // 세션이 끝났거나 승인이 취소되었으면 로그인 상태를 다시 조회해 접근 안내로 바꾼다.
        if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
        setError(failureOf(cause).message);
      },
    );
    return () => controller.abort();
  }, [attempt, refresh]);

  return (
    <>
      <PhotoGallery
        albums={albums}
        error={error}
        eventFilter={eventFilter}
        onEventFilterChange={setEventFilter}
        onRetry={reload}
        onChanged={reload}
        onDenied={() => void refresh()}
      />
      <PhotoUploadDialog
        open={uploading}
        eventNames={albums?.map((album) => album.eventName) ?? []}
        onClose={() => onUploadingChange(false)}
        onUploaded={({ done, finished }) => {
          reload();
          if (!finished) return;
          onUploadingChange(false);
          setEventFilter(ALL_EVENTS);
          toast(`사진 ${done}장을 올렸습니다`);
        }}
      />
    </>
  );
}
