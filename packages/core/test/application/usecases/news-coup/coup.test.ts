import { describe, expect, it } from 'vitest';
import { createCreateCoup } from '../../../../src/application/usecases/news-coup/create-coup';
import { createDeleteCoup } from '../../../../src/application/usecases/news-coup/delete-coup';
import { createListCoupAchievements } from '../../../../src/application/usecases/news-coup/list-coup-achievements';
import { createListCoupOpportunities } from '../../../../src/application/usecases/news-coup/list-coup-opportunities';
import { createRequestCoupPhotoUpload } from '../../../../src/application/usecases/news-coup/request-coup-photo-upload';
import { createUpdateCoup } from '../../../../src/application/usecases/news-coup/update-coup';
import { Forbidden, NotFound, Validation } from '../../../../src/domain/errors';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember } from '../../../support/fixtures';
import {
  makeCoupAchievement,
  makeCoupInterest,
  makeCoupOpportunity,
  makeMinimalCoupOpportunity,
} from '../../../support/news-coup/fixtures';

const author = { role: 'approved', memberId: 'member-1' } as const;
const other = { role: 'approved', memberId: 'member-2' } as const;
const admin = { role: 'admin', memberId: 'member-3' } as const;
// 2026-04-10 09:00 (서울)
const now = new Date('2026-04-10T00:00:00.000Z');

function seeded() {
  return createInMemoryDependencies({
    members: [makeApprovedMember(1), makeApprovedMember(2), makeAdminMember(3), makeMember(4)],
    now,
  });
}

const view = (path: string) => `https://storage.example.test/view/${path}?signed=1`;

const opportunity = {
  kind: 'opportunity',
  title: '테스트 R&D 컨소시엄',
  category: 'rnd',
  recruitStatus: 'open',
  partnerWanted: '센서 제작 기업',
} as const;

const achievement = {
  kind: 'achievement' as const,
  title: '테스트회사1·테스트회사2 선정',
  result: '컨소시엄 선정',
  date: '2026-03-01',
  partnerMemberIds: ['member-1', 'member-2'],
  photoPath: null,
};

describe('함께할 기회 목록', () => {
  it('모집 상태 → 마감일 순이고 관심 수, 내 관심, 남은 일수, 글쓴이 사진을 붙인다', async () => {
    const deps = seeded();
    await deps.coups.save(makeCoupOpportunity(1, { deadline: '2026-04-20' }));
    await deps.coups.save(makeCoupOpportunity(2, { deadline: '2026-04-12', authorId: 'member-2' }));
    await deps.coups.save(makeMinimalCoupOpportunity(3, { recruitStatus: 'closed', authorId: null }));
    await deps.coups.save(makeCoupOpportunity(4, { hiddenAt: now }));
    await deps.coups.save(makeCoupAchievement(5));
    await deps.coupInterests.add(makeCoupInterest('coup-2', 'member-1'));
    await deps.coupInterests.add(makeCoupInterest('coup-2', 'member-3'));

    const result = await createListCoupOpportunities(deps).execute(author);

    expect(result.map((item) => item.id)).toEqual(['coup-2', 'coup-1', 'coup-3']);
    expect(result[0]).toMatchObject({
      interestCount: 2,
      interestedByMe: true,
      daysUntilDeadline: 2,
      canEdit: false,
      isMine: false,
      author: { id: 'member-2', name: '회원2', company: '테스트회사2', photoUrl: view('members/member-2/profile.jpg') },
    });
    expect(result[1]).toMatchObject({ interestCount: 0, interestedByMe: false, daysUntilDeadline: 10, canEdit: true, isMine: true });
    expect(result[2]).toEqual({
      id: 'coup-3',
      kind: 'opportunity',
      title: '기회3',
      category: 'other',
      recruitStatus: 'closed',
      partnerWanted: '파트너',
      createdAt: expect.any(Date),
      author: null,
      interestCount: 0,
      interestedByMe: false,
      daysUntilDeadline: null,
      canEdit: false,
      isMine: false,
    });
    expect(deps.storage.viewRequests).toHaveLength(1);
  });

  it('글이 없으면 저장소 외 포트를 부르지 않고 빈 목록이다', async () => {
    const deps = seeded();
    expect(await createListCoupOpportunities(deps).execute(admin)).toEqual([]);
    expect(deps.storage.viewRequests).toEqual([]);
  });
});

describe('함께 해낸 성과 목록', () => {
  it('성과 날짜 최신순이고, 함께한 동문과 성과 사진 조회 주소를 한 번에 받는다. 저장소 경로는 내보내지 않는다', async () => {
    const deps = seeded();
    await deps.coups.save(makeCoupAchievement(1, { date: '2026-03-01' }));
    await deps.coups.save(makeCoupAchievement(2, { date: '2026-03-09', photoPath: null, partnerMemberIds: ['member-2'] }));
    await deps.coups.save(makeCoupOpportunity(3));

    const result = await createListCoupAchievements(deps).execute(other);

    expect(result.map((item) => item.id)).toEqual(['coup-2', 'coup-1']);
    expect(result[1]).toMatchObject({
      photoUrl: view('coup-photos/member-1/file-1.jpg'),
      partners: [
        { id: 'member-1', name: '회원1', photoUrl: view('members/member-1/profile.jpg') },
        { id: 'member-2', name: '회원2' },
      ],
      externalPartners: '테스트대학교 산학협력단',
      canEdit: false,
    });
    expect(result[0]).toMatchObject({ photoUrl: null, partners: [{ id: 'member-2' }] });
    for (const item of result) {
      expect(item).not.toHaveProperty('photoPath');
      expect(item).not.toHaveProperty('partnerMemberIds');
    }
    expect(deps.storage.viewRequests).toHaveLength(1);
  });
});

describe('Co-up 등록', () => {
  it('기회를 viewer 이름으로 저장하고 결과를 돌려준다', async () => {
    const deps = seeded();
    const result = await createCreateCoup(deps).execute(author, { ...opportunity, deadline: '2026-04-11' });
    expect(deps.coups.all()).toEqual([
      { id: 'id-1', ...opportunity, deadline: '2026-04-11', authorId: 'member-1', hiddenAt: null, createdAt: now },
    ]);
    expect(result).toMatchObject({ id: 'id-1', isMine: true, canEdit: true, daysUntilDeadline: 1, interestCount: 0 });
  });

  it('성과는 함께한 동문의 중복을 빼고 본인이 받은 사진 경로만 받는다', async () => {
    const deps = seeded();
    const photoPath = 'coup-photos/member-1/file-9.png';
    const result = await createCreateCoup(deps).execute(author, {
      ...achievement,
      partnerMemberIds: ['member-2', 'member-1', 'member-2'],
      photoPath,
    });
    expect(deps.coups.all()[0]).toMatchObject({ partnerMemberIds: ['member-2', 'member-1'], photoPath });
    expect(result).toMatchObject({ photoUrl: view(photoPath), partners: [{ id: 'member-2' }, { id: 'member-1' }] });
  });

  it.each([
    [{ photoPath: 'coup-photos/member-2/file-9.png' }, 'photoPath'],
    [{ photoPath: 'members/member-1/profile-1.png' }, 'photoPath'],
    [{ partnerMemberIds: [] }, 'partnerMemberIds'],
    [{ partnerMemberIds: ['member-4'] }, 'partnerMemberIds'],
    [{ partnerMemberIds: ['member-99'] }, 'partnerMemberIds'],
    [{ date: '2026-13-01' }, 'date'],
    [{ url: 'http://example.test' }, 'url'],
  ])('성과 입력 %o는 Validation이고 저장하지 않는다', async (patch, path) => {
    const deps = seeded();
    const run = createCreateCoup(deps).execute(author, { ...achievement, ...patch });
    await expect(run).rejects.toMatchObject({ issues: [{ path }] });
    await expect(run).rejects.toBeInstanceOf(Validation);
    expect(deps.coups.all()).toEqual([]);
  });
});

describe('Co-up 수정', () => {
  it('작성자는 고치고 관심 수는 그대로다', async () => {
    const deps = seeded();
    await deps.coups.save(makeCoupOpportunity(1));
    await deps.coupInterests.add(makeCoupInterest('coup-1', 'member-2'));
    const result = await createUpdateCoup(deps).execute(author, { coupId: 'coup-1', ...opportunity });
    expect(deps.coups.all()[0]).toEqual({ id: 'coup-1', ...opportunity, authorId: 'member-1', hiddenAt: null, createdAt: expect.any(Date) });
    expect(result).toMatchObject({ title: opportunity.title, interestCount: 1 });
  });

  it('남의 글은 Forbidden, 관리자는 고칠 수 있다', async () => {
    const deps = seeded();
    await deps.coups.save(makeCoupOpportunity(1));
    await expect(createUpdateCoup(deps).execute(other, { coupId: 'coup-1', ...opportunity })).rejects.toBeInstanceOf(Forbidden);
    await expect(createUpdateCoup(deps).execute(admin, { coupId: 'coup-1', ...opportunity })).resolves.toMatchObject({
      canEdit: true,
      isMine: false,
    });
  });

  it('구분을 바꾸면 Validation, 없는 글은 NotFound', async () => {
    const deps = seeded();
    await deps.coups.save(makeCoupOpportunity(1));
    await expect(createUpdateCoup(deps).execute(author, { coupId: 'coup-1', ...achievement })).rejects.toMatchObject({
      issues: [{ path: 'kind' }],
    });
    await expect(createUpdateCoup(deps).execute(author, { coupId: 'nope', ...opportunity })).rejects.toBeInstanceOf(NotFound);
  });

  it('성과 사진을 바꾸면 저장한 뒤 이전 파일을 지우고, 같은 경로는 다른 회원 폴더여도 유지할 수 있다', async () => {
    const deps = seeded();
    const old = 'coup-photos/member-1/file-1.jpg';
    await deps.coups.save(makeCoupAchievement(1, { photoPath: old }));

    await createUpdateCoup(deps).execute(admin, { coupId: 'coup-1', ...achievement, photoPath: old });
    expect(deps.storage.deleted).toEqual([]);

    const next = 'coup-photos/member-3/file-2.webp';
    await createUpdateCoup(deps).execute(admin, { coupId: 'coup-1', ...achievement, photoPath: next });
    expect(deps.coups.all()[0]).toMatchObject({ photoPath: next });
    expect(deps.storage.deleted).toEqual([old]);

    await expect(
      createUpdateCoup(deps).execute(admin, { coupId: 'coup-1', ...achievement, photoPath: 'coup-photos/member-1/file-3.jpg' }),
    ).rejects.toMatchObject({ issues: [{ path: 'photoPath' }] });

    await createUpdateCoup(deps).execute(admin, { coupId: 'coup-1', ...achievement, photoPath: null });
    expect(deps.storage.deleted).toEqual([old, next]);
  });

  it('성과 사진 경로를 생략하면 수정은 지금 사진을 유지하고, 등록은 사진 없이 저장한다', async () => {
    const deps = seeded();
    const old = 'coup-photos/member-1/file-1.jpg';
    await deps.coups.save(makeCoupAchievement(1, { photoPath: old }));
    const withoutPhoto = {
      kind: achievement.kind,
      title: achievement.title,
      result: achievement.result,
      date: achievement.date,
      partnerMemberIds: achievement.partnerMemberIds,
    };

    const updated = await createUpdateCoup(deps).execute(author, { coupId: 'coup-1', ...withoutPhoto, result: '바뀐 성과' });
    expect(deps.coups.all()[0]).toMatchObject({ photoPath: old, result: '바뀐 성과' });
    expect(updated).toMatchObject({ photoUrl: view(old) });
    expect(deps.storage.deleted).toEqual([]);

    await createCreateCoup(deps).execute(author, withoutPhoto);
    expect(deps.coups.all().find((post) => post.id === 'id-1')).toMatchObject({ photoPath: null });
  });
});

describe('Co-up 삭제', () => {
  it('성과를 지우면 사진 파일도 지우고 관심 표시도 사라진다', async () => {
    const deps = seeded();
    await deps.coups.save(makeCoupAchievement(1));
    await deps.coups.save(makeCoupOpportunity(2));
    await deps.coupInterests.add(makeCoupInterest('coup-2', 'member-2'));
    await createDeleteCoup(deps).execute(author, { coupId: 'coup-1' });
    await createDeleteCoup(deps).execute(admin, { coupId: 'coup-2' });
    expect(deps.coups.all()).toEqual([]);
    expect(deps.coupInterests.all()).toEqual([]);
    expect(deps.storage.deleted).toEqual(['coup-photos/member-1/file-1.jpg']);
  });

  it('남의 글은 Forbidden이고 지우지 않는다', async () => {
    const deps = seeded();
    await deps.coups.save(makeCoupOpportunity(1));
    await expect(createDeleteCoup(deps).execute(other, { coupId: 'coup-1' })).rejects.toBeInstanceOf(Forbidden);
    expect(deps.coups.all()).toHaveLength(1);
  });
});

describe('성과 사진 업로드 주소', () => {
  it('본인 폴더의 경로로 업로드 주소를 발급한다', async () => {
    const deps = seeded();
    const result = await createRequestCoupPhotoUpload(deps).execute(author, { contentType: 'image/webp' });
    expect(result.path).toBe('coup-photos/member-1/id-1.webp');
    expect(deps.storage.uploads).toEqual([{ path: result.path, contentType: 'image/webp' }]);
  });

  it('허용하지 않는 형식은 Validation', async () => {
    const deps = seeded();
    await expect(createRequestCoupPhotoUpload(deps).execute(author, { contentType: 'image/gif' })).rejects.toMatchObject({
      issues: [{ path: 'contentType' }],
    });
    expect(deps.storage.uploads).toEqual([]);
  });
});
