import { describe, expect, it } from 'vitest';
import { createRequestOwnPhotoUpload } from '../../../../src/application/usecases/members/request-own-photo-upload';
import { Validation } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';

const viewer = { role: 'pending', memberId: 'member-1' } as const;

describe('내 프로필 사진 업로드 주소 요청', () => {
  it.each([
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
  ])('%s는 회원 ID 폴더 아래 새 파일 경로로 업로드 주소를 발급한다', async (contentType, ext) => {
    const deps = createInMemoryDependencies();
    const result = await createRequestOwnPhotoUpload(deps).execute(viewer, { contentType });
    expect(result.path).toBe(`members/member-1/profile-id-1.${ext}`);
    expect(result.url).toContain(result.path);
    expect(deps.storage.uploads).toEqual([{ path: result.path, contentType }]);
  });

  it('요청할 때마다 다른 경로를 쓴다', async () => {
    const useCase = createRequestOwnPhotoUpload(createInMemoryDependencies());
    const a = await useCase.execute(viewer, { contentType: 'image/png' });
    const b = await useCase.execute(viewer, { contentType: 'image/png' });
    expect(a.path).not.toBe(b.path);
  });

  it.each(['image/gif', 'image/svg+xml', 'application/pdf', 'toString'])(
    '%s는 Validation이고 주소를 발급하지 않는다',
    async (contentType) => {
      const deps = createInMemoryDependencies();
      const run = createRequestOwnPhotoUpload(deps).execute(viewer, { contentType });
      await expect(run).rejects.toBeInstanceOf(Validation);
      await expect(run).rejects.toMatchObject({ issues: [{ path: 'contentType' }] });
      expect(deps.storage.uploads).toEqual([]);
    },
  );
});
