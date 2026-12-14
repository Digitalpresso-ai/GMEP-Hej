import { describe, expect, it } from 'vitest';
import { createUpdatePhoto } from '../../../../src/application/usecases/photos/update-photo';
import { Forbidden, NotFound, Unauthenticated, Validation } from '../../../../src/domain/errors';
import { anonymousViewer } from '../../../../src/domain/viewer';
import { recordCalls } from '../../../support/call-recorder';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember } from '../../../support/fixtures';
import { makeActivityPhoto } from '../../../support/photos';

const owner = { role: 'approved', memberId: 'member-1' } as const;
const other = { role: 'approved', memberId: 'member-2' } as const;
const admin = { role: 'admin', memberId: 'member-3' } as const;
const changes = { photoId: 'photo-1', eventName: ' 바뀐 행사 ', date: '2026-11-11' };

async function seeded() {
  const deps = createInMemoryDependencies({
    members: [makeApprovedMember(1), makeApprovedMember(2), makeAdminMember(3), makeMember(4)],
  });
  await deps.photos.save(makeActivityPhoto(1));
  return deps;
}

describe('활동사진 수정', () => {
  it.each([
    ['올린 사람', owner],
    ['관리자', admin],
  ])('%s는 행사명·날짜·설명을 바꾸고, 입력에 없는 설명은 지운다', async (_name, viewer) => {
    const deps = await seeded();
    const result = await createUpdatePhoto(deps).execute(viewer, changes);
    const expected = makeActivityPhoto(1, { eventName: '바뀐 행사', date: '2026-11-11' });
    delete expected.caption;
    expect(deps.photos.all()).toEqual([expected]);
    expect(result).toMatchObject({ id: 'photo-1', eventName: '바뀐 행사', date: '2026-11-11', canManage: true });
    expect(result).not.toHaveProperty('caption');
  });

  it('설명을 보내면 앞뒤 공백을 지우고 바꾼다', async () => {
    const deps = await seeded();
    await createUpdatePhoto(deps).execute(owner, { ...changes, caption: ' 새 설명 ' });
    expect(deps.photos.all()[0]?.caption).toBe('새 설명');
  });

  it('남의 사진은 Forbidden이고 저장하지 않는다', async () => {
    const deps = await seeded();
    await expect(createUpdatePhoto(deps).execute(other, changes)).rejects.toBeInstanceOf(Forbidden);
    expect(deps.photos.all()).toEqual([makeActivityPhoto(1)]);
  });

  it('올린 사람이 탈퇴한 사진은 관리자만 바꿀 수 있다', async () => {
    const deps = await seeded();
    await deps.members.delete('member-1');
    await expect(createUpdatePhoto(deps).execute(owner, changes)).rejects.toBeInstanceOf(Forbidden);
    await expect(createUpdatePhoto(deps).execute(admin, changes)).resolves.toMatchObject({ eventName: '바뀐 행사' });
  });

  it('없는 사진과 숨김 사진은 NotFound다', async () => {
    const deps = await seeded();
    await deps.photos.save(makeActivityPhoto(2, { hiddenAt: new Date() }));
    await expect(createUpdatePhoto(deps).execute(owner, { ...changes, photoId: 'photo-x' })).rejects.toBeInstanceOf(NotFound);
    await expect(createUpdatePhoto(deps).execute(admin, { ...changes, photoId: 'photo-2' })).rejects.toBeInstanceOf(NotFound);
  });

  it('사진 ID가 없으면 대상 없이 검사해 승인 동문은 Forbidden, 관리자는 NotFound이고 저장소를 호출하지 않는다', async () => {
    const { deps, calls } = recordCalls(await seeded());
    const input = { eventName: '행사', date: '2026-11-11' } as never;
    await expect(createUpdatePhoto(deps).execute(owner, input)).rejects.toBeInstanceOf(Forbidden);
    await expect(createUpdatePhoto(deps).execute(admin, input)).rejects.toBeInstanceOf(NotFound);
    expect(calls).toEqual([]);
  });

  it('날짜가 맞지 않으면 Validation이다', async () => {
    const deps = await seeded();
    await expect(createUpdatePhoto(deps).execute(owner, { ...changes, date: '2026-13-01' })).rejects.toBeInstanceOf(
      Validation,
    );
  });

  it.each([
    ['anon', anonymousViewer, Unauthenticated],
    ['pending', { role: 'pending', memberId: 'member-4' } as const, Forbidden],
  ])('%s는 저장소·포트를 호출하기 전에 거부한다', async (_name, viewer, error) => {
    const { deps, calls } = recordCalls(await seeded());
    await expect(createUpdatePhoto(deps).execute(viewer, changes)).rejects.toBeInstanceOf(error);
    expect(calls).toEqual([]);
  });
});
