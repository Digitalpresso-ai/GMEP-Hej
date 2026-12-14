import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/client';
import { deletePhoto, listPhotoAlbums, PHOTO_UPLOAD_FAILED, updatePhoto, uploadActivityPhoto } from '../../src/api/photos';
import { json, noContent, stubFetch } from '../fetch-mock';

const ORIGINAL_URL = 'https://storage.example.test/upload/original?token=a';
const THUMBNAIL_URL = 'https://storage.example.test/upload/thumbnail?token=b';
const PHOTO = {
  id: 'p1',
  eventName: '2026 테스트 송년회',
  date: '2026-12-01',
  caption: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  url: 'https://storage.example.test/view/o',
  thumbnailUrl: 'https://storage.example.test/view/t',
  canManage: true,
};
const UPLOAD = {
  original: { path: 'activity-photos/m-approved/f1/original.jpg', url: ORIGINAL_URL },
  thumbnail: { path: 'activity-photos/m-approved/f1/thumbnail.jpg', url: THUMBNAIL_URL },
};
const jpeg = (size = 3) => new Blob([new Uint8Array(size)], { type: 'image/jpeg' }) as Blob & { type: 'image/jpeg' };
const details = { eventName: '2026 테스트 송년회', date: '2026-12-01' };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('photos API', () => {
  it('앨범 목록을 조회한다', async () => {
    const { calls } = stubFetch(() => json(200, [{ eventName: '송년회', date: '2026-12-01', photos: [PHOTO] }]));
    await expect(listPhotoAlbums()).resolves.toHaveLength(1);
    expect(calls()[0]).toMatchObject({ url: '/api/photos', method: 'GET' });
  });

  it('업로드 주소 요청 → 원본 PUT → 작은 사진 PUT → 등록 순서로 한 장을 올린다', async () => {
    const { calls } = stubFetch((url) => {
      if (url === '/api/photos/upload-url') return json(200, UPLOAD);
      if (url.startsWith('https://storage.example.test/upload/')) return new Response(null, { status: 200 });
      return json(201, PHOTO);
    });
    const original = jpeg(10);
    const thumbnail = jpeg(2);

    await expect(uploadActivityPhoto({ original, thumbnail }, details)).resolves.toEqual(PHOTO);

    const list = calls();
    expect(list.map(({ method, url }) => `${method} ${url}`)).toEqual([
      'POST /api/photos/upload-url',
      `PUT ${ORIGINAL_URL}`,
      `PUT ${THUMBNAIL_URL}`,
      'POST /api/photos',
    ]);
    expect(list[0]?.body).toEqual({ contentType: 'image/jpeg', thumbnailContentType: 'image/jpeg' });
    expect(list[1]).toMatchObject({ body: original });
    expect(list[1]?.init?.credentials).toBe('omit');
    expect(list[2]).toMatchObject({ body: thumbnail });
    expect(list[3]?.body).toEqual({ path: UPLOAD.original.path, thumbnailPath: UPLOAD.thumbnail.path, ...details });
  });

  it('작은 사진 업로드만 실패하면 작은 사진 없이 등록한다', async () => {
    const { calls } = stubFetch((url) => {
      if (url === '/api/photos/upload-url') return json(200, UPLOAD);
      if (url === THUMBNAIL_URL) return new Response(null, { status: 400 });
      if (url === ORIGINAL_URL) return new Response(null, { status: 200 });
      return json(201, PHOTO);
    });
    await uploadActivityPhoto({ original: jpeg(), thumbnail: jpeg() }, details);
    expect(calls().at(-1)?.body).toMatchObject({ thumbnailPath: null });
  });

  it('원본 업로드가 실패하면 등록하지 않고 업로드 실패 문구로 알린다', async () => {
    const { calls } = stubFetch((url) => {
      if (url === '/api/photos/upload-url') return json(200, UPLOAD);
      return new Response(null, { status: 413 });
    });
    const run = uploadActivityPhoto({ original: jpeg(), thumbnail: null }, details);
    await expect(run).rejects.toBeInstanceOf(ApiError);
    await expect(run).rejects.toMatchObject({ message: PHOTO_UPLOAD_FAILED });
    expect(calls().map((c) => c.url)).toEqual(['/api/photos/upload-url', ORIGINAL_URL]);
  });

  it('수정은 PATCH, 삭제는 DELETE로 보낸다', async () => {
    const { calls } = stubFetch((_url, init) => (init?.method === 'DELETE' ? noContent() : json(200, PHOTO)));
    await updatePhoto('p 1', { eventName: '바뀐 행사', date: '2026-11-11' });
    await deletePhoto('p 1');
    expect(calls().map(({ method, url }) => `${method} ${url}`)).toEqual(['PATCH /api/photos/p%201', 'DELETE /api/photos/p%201']);
    expect(calls()[0]?.body).toEqual({ eventName: '바뀐 행사', date: '2026-11-11' });
  });
});
