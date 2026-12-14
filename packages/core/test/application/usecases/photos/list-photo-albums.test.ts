import { describe, expect, it } from 'vitest';
import { createListPhotoAlbums } from '../../../../src/application/usecases/photos/list-photo-albums';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember } from '../../../support/fixtures';
import { makeActivityPhoto, makeMinimalActivityPhoto } from '../../../support/photos';

const owner = { role: 'approved', memberId: 'member-1' } as const;
const other = { role: 'approved', memberId: 'member-2' } as const;
const admin = { role: 'admin', memberId: 'member-3' } as const;
const at = (day: number) => new Date(Date.UTC(2026, 0, day));
const view = (path: string) => `https://storage.example.test/view/${path}?signed=1`;

async function seeded() {
  const deps = createInMemoryDependencies({
    members: [makeApprovedMember(1), makeApprovedMember(2), makeAdminMember(3)],
  });
  await deps.photos.save(makeActivityPhoto(1, { eventName: '송년회', date: '2026-12-01', createdAt: at(3) }));
  await deps.photos.save(makeMinimalActivityPhoto(2, { eventName: '송년회 ', date: '2026-12-02', createdAt: at(2) }));
  await deps.photos.save(makeActivityPhoto(3, { eventName: '워크숍', date: '2026-10-01', createdAt: at(1), authorId: 'member-2' }));
  await deps.photos.save(makeActivityPhoto(4, { eventName: '송년회', hiddenAt: at(5) }));
  return deps;
}

describe('활동사진 앨범 목록', () => {
  it('행사명으로 묶어 최신 앨범부터, 앨범 안은 먼저 올린 순으로 돌려주고 숨김 사진은 뺀다', async () => {
    const deps = await seeded();
    const albums = await createListPhotoAlbums(deps).execute(owner);
    expect(albums.map((a) => [a.eventName, a.date, a.photos.map((p) => p.id)])).toEqual([
      ['송년회', '2026-12-02', ['photo-2', 'photo-1']],
      ['워크숍', '2026-10-01', ['photo-3']],
    ]);
  });

  it('원본·작은 사진 경로를 한 번에 넘겨 주소를 받고, 응답에는 경로 대신 주소만 넣는다', async () => {
    const deps = await seeded();
    const albums = await createListPhotoAlbums(deps).execute(owner);
    expect(deps.storage.viewRequests).toHaveLength(1);
    expect(deps.storage.viewRequests[0]).toHaveLength(5);
    const [second, first] = albums[0]!.photos;
    expect(first).toEqual({
      id: 'photo-1',
      eventName: '송년회',
      date: '2026-12-01',
      caption: '사진1의 설명',
      createdAt: at(3),
      url: view('activity-photos/member-1/file-1/original.jpg'),
      thumbnailUrl: view('activity-photos/member-1/file-1/thumbnail.jpg'),
      canManage: true,
    });
    expect(second).not.toHaveProperty('caption');
    expect(second!.thumbnailUrl).toBe(second!.url);
    for (const photo of albums.flatMap((a) => a.photos)) {
      expect(photo).not.toHaveProperty('path');
      expect(photo).not.toHaveProperty('thumbnailPath');
    }
  });

  it('canManage는 올린 사람 본인과 관리자에게만 true다. 올린 사람이 탈퇴한 사진은 관리자만', async () => {
    const deps = await seeded();
    await deps.photos.save(makeActivityPhoto(5, { eventName: '워크숍', authorId: null }));
    const manage = async (viewer: typeof owner | typeof other | typeof admin) =>
      Object.fromEntries(
        (await createListPhotoAlbums(deps).execute(viewer)).flatMap((a) => a.photos).map((p) => [p.id, p.canManage]),
      );
    expect(await manage(owner)).toEqual({ 'photo-1': true, 'photo-2': true, 'photo-3': false, 'photo-5': false });
    expect(await manage(other)).toEqual({ 'photo-1': false, 'photo-2': false, 'photo-3': true, 'photo-5': false });
    expect(await manage(admin)).toEqual({ 'photo-1': true, 'photo-2': true, 'photo-3': true, 'photo-5': true });
  });

  it('저장소에 파일이 없어 주소를 받지 못한 사진은 주소가 null이다', async () => {
    const deps = await seeded();
    deps.storage.createViewUrls = async () => new Map();
    const albums = await createListPhotoAlbums(deps).execute(owner);
    expect(albums[0]!.photos[0]).toMatchObject({ url: null, thumbnailUrl: null });
  });

  it('사진이 없으면 빈 목록이고 주소를 요청하지 않는다', async () => {
    const deps = createInMemoryDependencies();
    expect(await createListPhotoAlbums(deps).execute(admin)).toEqual([]);
    expect(deps.storage.viewRequests).toEqual([]);
  });
});
