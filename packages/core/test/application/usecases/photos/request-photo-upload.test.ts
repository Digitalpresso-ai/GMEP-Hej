import { describe, expect, it } from 'vitest';
import { createRequestPhotoUpload } from '../../../../src/application/usecases/photos/request-photo-upload';
import { Validation } from '../../../../src/domain/errors';
import { isOwnActivityPhotoPair } from '../../../../src/domain/photos/activity-photo-path';
import { createInMemoryDependencies } from '../../../support/dependencies';

const viewer = { role: 'approved', memberId: 'member-1' } as const;

describe('활동사진 업로드 주소 요청', () => {
  it('같은 파일 ID 폴더에 원본과 작은 사진의 업로드 주소를 발급한다', async () => {
    const deps = createInMemoryDependencies();
    const result = await createRequestPhotoUpload(deps).execute(viewer, {
      contentType: 'image/png',
      thumbnailContentType: 'image/jpeg',
    });
    expect(result.original.path).toBe('activity-photos/member-1/id-1/original.png');
    expect(result.thumbnail.path).toBe('activity-photos/member-1/id-1/thumbnail.jpg');
    expect(result.original.url).toContain(result.original.path);
    expect(deps.storage.uploads).toEqual([
      { path: result.original.path, contentType: 'image/png' },
      { path: result.thumbnail.path, contentType: 'image/jpeg' },
    ]);
    expect(isOwnActivityPhotoPair('member-1', result.original.path, result.thumbnail.path)).toBe(true);
  });

  it('요청마다 새 파일 ID를 쓴다', async () => {
    const useCase = createRequestPhotoUpload(createInMemoryDependencies());
    const input = { contentType: 'image/webp', thumbnailContentType: 'image/webp' };
    const a = await useCase.execute(viewer, input);
    const b = await useCase.execute(viewer, input);
    expect(a.original.path).not.toBe(b.original.path);
  });

  it.each([
    [{ contentType: 'image/gif', thumbnailContentType: 'image/jpeg' }, ['contentType']],
    [{ contentType: 'image/jpeg', thumbnailContentType: 'image/svg+xml' }, ['thumbnailContentType']],
    [{ contentType: 'toString', thumbnailContentType: 'application/pdf' }, ['contentType', 'thumbnailContentType']],
  ])('허용하지 않는 형식 %o는 Validation이고 주소를 발급하지 않는다', async (input, paths) => {
    const deps = createInMemoryDependencies();
    const run = createRequestPhotoUpload(deps).execute(viewer, input);
    await expect(run).rejects.toBeInstanceOf(Validation);
    await expect(run).rejects.toMatchObject({ issues: paths.map((path) => ({ path })) });
    expect(deps.storage.uploads).toEqual([]);
  });
});
