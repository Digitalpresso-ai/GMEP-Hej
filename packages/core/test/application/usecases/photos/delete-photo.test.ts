import { describe, expect, it, vi } from 'vitest';
import { createDeletePhoto } from '../../../../src/application/usecases/photos/delete-photo';
import { Forbidden, NotFound, Unauthenticated } from '../../../../src/domain/errors';
import { anonymousViewer } from '../../../../src/domain/viewer';
import { recordCalls } from '../../../support/call-recorder';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember } from '../../../support/fixtures';
import { makeActivityPhoto, makeMinimalActivityPhoto } from '../../../support/photos';

const owner = { role: 'approved', memberId: 'member-1' } as const;
const other = { role: 'approved', memberId: 'member-2' } as const;
const admin = { role: 'admin', memberId: 'member-3' } as const;

async function seeded() {
  const deps = createInMemoryDependencies({
    members: [makeApprovedMember(1), makeApprovedMember(2), makeAdminMember(3), makeMember(4)],
  });
  await deps.photos.save(makeActivityPhoto(1));
  await deps.photos.save(makeMinimalActivityPhoto(2));
  return deps;
}

describe('활동사진 삭제', () => {
  it.each([
    ['올린 사람', owner],
    ['관리자', admin],
  ])('%s가 지우면 DB 행을 먼저 지우고 원본·작은 사진 파일을 지운다', async (_name, viewer) => {
    const { deps, calls } = recordCalls(await seeded());
    await createDeletePhoto(deps).execute(viewer, { photoId: 'photo-1' });
    expect(calls).toEqual(['photos.findById', 'photos.delete', 'storage.delete']);
    expect(deps.photos.all().map((p) => p.id)).toEqual(['photo-2']);
    expect(deps.storage.deleted).toEqual([makeActivityPhoto(1).path, makeActivityPhoto(1).thumbnailPath]);
  });

  it('작은 사진이 없으면 원본만 지운다', async () => {
    const deps = await seeded();
    await createDeletePhoto(deps).execute(owner, { photoId: 'photo-2' });
    expect(deps.storage.deleted).toEqual([makeMinimalActivityPhoto(2).path]);
  });

  it('DB 행 삭제가 실패하면 파일을 지우지 않는다', async () => {
    const deps = await seeded();
    vi.spyOn(deps.photos, 'delete').mockRejectedValueOnce(new Error('삭제 실패'));
    await expect(createDeletePhoto(deps).execute(owner, { photoId: 'photo-1' })).rejects.toThrow('삭제 실패');
    expect(deps.storage.deleted).toEqual([]);
  });

  it('행을 지운 뒤 파일 삭제가 실패해도 사진 삭제는 성공한다', async () => {
    const deps = await seeded();
    vi.spyOn(deps.storage, 'delete').mockRejectedValueOnce(new Error('저장소 실패'));
    await expect(createDeletePhoto(deps).execute(owner, { photoId: 'photo-1' })).resolves.toBeUndefined();
    expect(deps.photos.all().map((p) => p.id)).toEqual(['photo-2']);
  });

  it('남의 사진은 Forbidden이고 아무것도 지우지 않는다', async () => {
    const deps = await seeded();
    await expect(createDeletePhoto(deps).execute(other, { photoId: 'photo-1' })).rejects.toBeInstanceOf(Forbidden);
    expect(deps.photos.all()).toHaveLength(2);
    expect(deps.storage.deleted).toEqual([]);
  });

  it('없는 사진과 숨김 사진은 NotFound다', async () => {
    const deps = await seeded();
    await deps.photos.save(makeActivityPhoto(3, { hiddenAt: new Date() }));
    await expect(createDeletePhoto(deps).execute(admin, { photoId: 'photo-x' })).rejects.toBeInstanceOf(NotFound);
    await expect(createDeletePhoto(deps).execute(owner, { photoId: 'photo-3' })).rejects.toBeInstanceOf(NotFound);
  });

  it.each([
    ['anon', anonymousViewer, Unauthenticated],
    ['pending', { role: 'pending', memberId: 'member-4' } as const, Forbidden],
  ])('%s는 저장소·포트를 호출하기 전에 거부한다', async (_name, viewer, error) => {
    const { deps, calls } = recordCalls(await seeded());
    await expect(createDeletePhoto(deps).execute(viewer, { photoId: 'photo-1' })).rejects.toBeInstanceOf(error);
    expect(calls).toEqual([]);
  });
});
