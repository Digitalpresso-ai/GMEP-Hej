import { describe, expect, it, vi } from 'vitest';
import { createCreatePhoto } from '../../../../src/application/usecases/photos/create-photo';
import { Conflict, Validation } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { fixtureDate, makeApprovedMember } from '../../../support/fixtures';

const viewer = { role: 'approved', memberId: 'member-1' } as const;
const original = 'activity-photos/member-1/file-9/original.jpg';
const thumbnail = 'activity-photos/member-1/file-9/thumbnail.jpg';
const details = { eventName: '  2026 테스트 송년회 ', date: '2026-12-05', caption: ' 단체 사진 ' };

function deps() {
  return createInMemoryDependencies({ members: [makeApprovedMember(1), makeApprovedMember(2)] });
}

describe('활동사진 등록', () => {
  it('본인 경로 쌍을 행사명·날짜·설명과 함께 저장하고 주소가 붙은 사진을 돌려준다', async () => {
    const d = deps();
    const result = await createCreatePhoto(d).execute(viewer, { path: original, thumbnailPath: thumbnail, ...details });
    expect(d.photos.all()).toEqual([
      {
        id: 'id-1',
        path: original,
        thumbnailPath: thumbnail,
        eventName: '2026 테스트 송년회',
        date: '2026-12-05',
        caption: '단체 사진',
        authorId: 'member-1',
        hiddenAt: null,
        createdAt: fixtureDate,
      },
    ]);
    expect(result).toEqual({
      id: 'id-1',
      eventName: '2026 테스트 송년회',
      date: '2026-12-05',
      caption: '단체 사진',
      createdAt: fixtureDate,
      url: `https://storage.example.test/view/${original}?signed=1`,
      thumbnailUrl: `https://storage.example.test/view/${thumbnail}?signed=1`,
      canManage: true,
    });
  });

  it('작은 사진 없이도 등록하고, 빈 설명은 저장하지 않는다', async () => {
    const d = deps();
    const result = await createCreatePhoto(d).execute(viewer, {
      path: original,
      thumbnailPath: null,
      eventName: '행사',
      date: '2026-12-05',
      caption: '  ',
    });
    expect(d.photos.all()[0]).not.toHaveProperty('caption');
    expect(result.thumbnailUrl).toBe(result.url);
  });

  it.each([
    ['남의 폴더', 'activity-photos/member-2/file-9/original.jpg', null],
    ['프로필 사진 경로', 'members/member-1/profile-id-1.png', null],
    ['상위 폴더', 'activity-photos/member-1/../member-2/file-9/original.jpg', null],
    ['원본 자리에 작은 사진', thumbnail, null],
    ['다른 파일 ID의 작은 사진', original, 'activity-photos/member-1/file-8/thumbnail.jpg'],
    ['남의 작은 사진', original, 'activity-photos/member-2/file-9/thumbnail.jpg'],
  ])('%s 경로는 Validation이고 저장하지 않는다', async (_name, path, thumbnailPath) => {
    const d = deps();
    const run = createCreatePhoto(d).execute(viewer, { path, thumbnailPath, ...details });
    await expect(run).rejects.toBeInstanceOf(Validation);
    await expect(run).rejects.toMatchObject({ issues: [{ path: 'path' }] });
    expect(d.photos.all()).toEqual([]);
  });

  it.each([
    [{ eventName: '   ', date: '2026-12-05' }, ['eventName']],
    [{ eventName: '행사', date: '2026-02-30' }, ['date']],
    [{ eventName: '', date: '12/05' }, ['eventName', 'date']],
  ])('행사명·날짜가 맞지 않으면(%o) Validation이다', async (input, paths) => {
    const d = deps();
    const run = createCreatePhoto(d).execute(viewer, { path: original, thumbnailPath: thumbnail, ...input });
    await expect(run).rejects.toMatchObject({ issues: paths.map((path) => ({ path })) });
    expect(d.photos.all()).toEqual([]);
  });

  it('같은 원본 경로를 다시 등록하면 Conflict이고 주소를 발급하지 않는다', async () => {
    const d = deps();
    const useCase = createCreatePhoto(d);
    await useCase.execute(viewer, { path: original, thumbnailPath: thumbnail, ...details });
    const viewUrls = vi.spyOn(d.storage, 'createViewUrls');
    await expect(useCase.execute(viewer, { path: original, thumbnailPath: thumbnail, ...details })).rejects.toBeInstanceOf(
      Conflict,
    );
    expect(viewUrls).not.toHaveBeenCalled();
    expect(d.photos.all()).toHaveLength(1);
  });
});
