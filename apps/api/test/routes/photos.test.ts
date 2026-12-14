import {
  activityPhotoSchema,
  errorBodySchema,
  photoAlbumListResponseSchema,
  photoUploadUrlResponseSchema,
} from '@gmep-hej/contracts';
import { makeActivityPhoto, makeMinimalActivityPhoto } from '@gmep-hej/core/test-support';
import { describe, expect, it } from 'vitest';
import { createTestApi, roleMembers, type TestApi } from '../support';

const approvedId = roleMembers.approved.id;
const ownPath = (fileId: string, variant: 'original' | 'thumbnail' = 'original') =>
  `activity-photos/${approvedId}/${fileId}/${variant}.jpg`;
const details = { eventName: '2026 테스트 송년회', date: '2026-12-01', caption: '단체 사진' };

/** 응답 본문 어디에도 저장소 경로(activity-photos/...)가 없는지. 서명 주소 안에 경로가 들어가는 가짜 저장소라 주소는 지운다. */
function expectNoStoragePath(body: unknown) {
  const text = JSON.stringify(body, (key, value: unknown) => (key === 'url' || key === 'thumbnailUrl' ? undefined : value));
  expect(text).not.toMatch(/activity-photos\//);
  expect(text).not.toMatch(/"(path|thumbnailPath)"/);
}

async function seed(t: TestApi) {
  await t.deps.photos.save(makeActivityPhoto(1, { authorId: approvedId, eventName: '송년회', date: '2026-12-01' }));
  await t.deps.photos.save(makeMinimalActivityPhoto(2, { authorId: roleMembers.admin.id, eventName: '워크숍', date: '2026-10-01' }));
}

describe('GET /api/photos', () => {
  it.each(['approved', 'admin'] as const)('%s는 앨범 목록을 조회 주소와 함께 받고 경로는 받지 않는다', async (role) => {
    const t = createTestApi();
    await seed(t);

    const res = await t.request(role, 'GET', '/api/photos');
    const raw = (await res.json()) as unknown;
    const albums = photoAlbumListResponseSchema.parse(raw);

    expect(res.status).toBe(200);
    expect(albums.map((a) => [a.eventName, a.photos.map((p) => p.id)])).toEqual([
      ['송년회', ['photo-1']],
      ['워크숍', ['photo-2']],
    ]);
    expect(albums[0]!.photos[0]).toMatchObject({
      caption: '사진1의 설명',
      url: expect.stringContaining('/view/'),
      thumbnailUrl: expect.stringContaining('thumbnail.jpg'),
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(albums[1]!.photos[0]).toMatchObject({ caption: null });
    expectNoStoragePath(raw);
  });

  it('canManage는 올린 사람 본인과 관리자에게만 true다', async () => {
    const t = createTestApi();
    await seed(t);
    const manage = async (role: 'approved' | 'admin') =>
      photoAlbumListResponseSchema
        .parse(await (await t.request(role, 'GET', '/api/photos')).json())
        .flatMap((a) => a.photos.map((p) => [p.id, p.canManage]));

    expect(await manage('approved')).toEqual([
      ['photo-1', true],
      ['photo-2', false],
    ]);
    expect(await manage('admin')).toEqual([
      ['photo-1', true],
      ['photo-2', true],
    ]);
  });

  it.each([
    ['anon', 401],
    ['pending', 403],
  ] as const)('%s는 %i이고 본문에 오류 정보만 있다', async (role, status) => {
    const t = createTestApi();
    await seed(t);

    const res = await t.request(role, 'GET', '/api/photos');

    expect(res.status).toBe(status);
    expect(Object.keys(errorBodySchema.parse(await res.json())).sort()).toEqual(['code', 'message']);
    expect(t.deps.storage.viewRequests).toEqual([]);
  });
});

describe('사진 올리기: 업로드 주소 → 등록', () => {
  it('승인 동문은 본인 폴더의 두 업로드 주소를 받고, 받은 경로로 등록한다', async () => {
    const t = createTestApi();

    const urlRes = await t.request('approved', 'POST', '/api/photos/upload-url', {
      body: { contentType: 'image/jpeg', thumbnailContentType: 'image/jpeg' },
    });
    const upload = photoUploadUrlResponseSchema.parse(await urlRes.json());
    expect(urlRes.status).toBe(200);
    expect(upload.original.path).toBe(ownPath('id-1'));
    expect(upload.thumbnail.path).toBe(ownPath('id-1', 'thumbnail'));

    const res = await t.request('approved', 'POST', '/api/photos', {
      body: { path: upload.original.path, thumbnailPath: upload.thumbnail.path, ...details },
    });
    const raw = (await res.json()) as unknown;

    expect(res.status).toBe(201);
    expect(activityPhotoSchema.parse(raw)).toMatchObject({ ...details, canManage: true });
    expectNoStoragePath(raw);
    expect(t.deps.photos.all()).toMatchObject([{ path: ownPath('id-1'), authorId: approvedId }]);
  });

  it.each([
    ['남의 폴더', `activity-photos/${roleMembers.admin.id}/f1/original.jpg`, null],
    ['프로필 사진 경로', `members/${approvedId}/profile-f1.jpg`, null],
    ['다른 파일 ID의 작은 사진', ownPath('f1'), ownPath('f2', 'thumbnail')],
  ])('%s로 등록하면 422이고 저장하지 않는다', async (_name, path, thumbnailPath) => {
    const t = createTestApi();

    const res = await t.request('approved', 'POST', '/api/photos', { body: { path, thumbnailPath, ...details } });

    expect(res.status).toBe(422);
    expect(errorBodySchema.parse(await res.json()).fields).toEqual({ path: '사진을 다시 올려 주세요.' });
    expect(t.deps.photos.all()).toEqual([]);
  });

  it('허용하지 않는 형식의 업로드 주소 요청은 422이고 주소를 발급하지 않는다', async () => {
    const t = createTestApi();

    const res = await t.request('approved', 'POST', '/api/photos/upload-url', {
      body: { contentType: 'image/gif', thumbnailContentType: 'image/jpeg' },
    });

    expect(res.status).toBe(422);
    expect(errorBodySchema.parse(await res.json()).fields).toEqual({ contentType: 'JPG, PNG, WebP 사진만 올릴 수 있습니다.' });
    expect(t.deps.storage.uploads).toEqual([]);
  });

  it('같은 경로를 두 번 등록하면 409다', async () => {
    const t = createTestApi();
    const body = { path: ownPath('f1'), thumbnailPath: null, ...details };
    await t.request('approved', 'POST', '/api/photos', { body });

    expect((await t.request('approved', 'POST', '/api/photos', { body })).status).toBe(409);
  });

  it.each([
    ['anon', 401],
    ['pending', 403],
  ] as const)('%s는 업로드 주소와 등록 모두 %i이다', async (role, status) => {
    const t = createTestApi();

    const urlRes = await t.request(role, 'POST', '/api/photos/upload-url', {
      body: { contentType: 'image/jpeg', thumbnailContentType: 'image/jpeg' },
    });
    const res = await t.request(role, 'POST', '/api/photos', { body: { path: ownPath('f1'), thumbnailPath: null, ...details } });

    expect([urlRes.status, res.status]).toEqual([status, status]);
    expect(t.deps.storage.uploads).toEqual([]);
  });
});

describe('PATCH /api/photos/:photoId', () => {
  const changes = { eventName: '바뀐 행사', date: '2026-11-11' };

  it('올린 사람은 행사명·날짜·설명을 바꾼다. 보내지 않은 설명은 지워진다', async () => {
    const t = createTestApi();
    await seed(t);

    const res = await t.request('approved', 'PATCH', '/api/photos/photo-1', { body: changes });
    const raw = (await res.json()) as unknown;

    expect(res.status).toBe(200);
    expect(activityPhotoSchema.parse(raw)).toMatchObject({ ...changes, caption: null });
    expectNoStoragePath(raw);
  });

  it('남의 사진은 403이고 관리자는 바꿀 수 있다', async () => {
    const t = createTestApi();
    await seed(t);

    const denied = await t.request('approved', 'PATCH', '/api/photos/photo-2', { body: changes });
    expect(denied.status).toBe(403);
    expect(Object.keys(errorBodySchema.parse(await denied.json())).sort()).toEqual(['code', 'message']);
    expect((await t.deps.photos.findById('photo-2', { includeHidden: true }))?.eventName).toBe('워크숍');

    const allowed = await t.request('admin', 'PATCH', '/api/photos/photo-1', { body: changes });
    expect(allowed.status).toBe(200);
    expect(activityPhotoSchema.parse(await allowed.json()).canManage).toBe(true);
  });

  it('없는 사진은 404, 날짜 형식이 틀리면 422다', async () => {
    const t = createTestApi();
    await seed(t);

    expect((await t.request('admin', 'PATCH', '/api/photos/photo-x', { body: changes })).status).toBe(404);
    expect((await t.request('approved', 'PATCH', '/api/photos/photo-1', { body: { ...changes, date: '2026-02-30' } })).status).toBe(422);
  });
});

describe('DELETE /api/photos/:photoId', () => {
  it('올린 사람이 지우면 204이고 행과 원본·작은 사진 파일이 지워진다', async () => {
    const t = createTestApi();
    await seed(t);

    const res = await t.request('approved', 'DELETE', '/api/photos/photo-1');

    expect(res.status).toBe(204);
    expect(t.deps.photos.all().map((p) => p.id)).toEqual(['photo-2']);
    expect(t.deps.storage.deleted).toEqual([makeActivityPhoto(1).path, makeActivityPhoto(1).thumbnailPath]);
  });

  it('남의 사진은 403이고 관리자는 지울 수 있다', async () => {
    const t = createTestApi();
    await seed(t);

    expect((await t.request('approved', 'DELETE', '/api/photos/photo-2')).status).toBe(403);
    expect(t.deps.photos.all()).toHaveLength(2);
    expect(t.deps.storage.deleted).toEqual([]);

    expect((await t.request('admin', 'DELETE', '/api/photos/photo-1')).status).toBe(204);
    expect(t.deps.photos.all().map((p) => p.id)).toEqual(['photo-2']);
  });

  it.each([
    ['anon', 401],
    ['pending', 403],
  ] as const)('%s는 %i이고 지우지 않는다', async (role, status) => {
    const t = createTestApi();
    await seed(t);

    expect((await t.request(role, 'DELETE', '/api/photos/photo-1')).status).toBe(status);
    expect(t.deps.photos.all()).toHaveLength(2);
  });
});
