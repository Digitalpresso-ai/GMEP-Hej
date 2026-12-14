import { describe, expect, it } from 'vitest';
import { createViewHomeSummary } from '../../../../src/application/usecases/news-coup/view-home-summary';
import { createInMemoryDependencies } from '../../../support/dependencies';
import { makeAdminMember, makeApprovedMember, makeMember } from '../../../support/fixtures';
import {
  makeCoupAchievement,
  makeCoupOpportunity,
  makeInvestmentNews,
  makeMinimalNewsPost,
  makeNewsPost,
} from '../../../support/news-coup/fixtures';
import { makeActivityPhoto, makeMinimalActivityPhoto } from '../../../support/photos/fixtures';

const viewer = { role: 'approved', memberId: 'member-1' } as const;
const now = new Date('2026-04-10T00:00:00.000Z');
const view = (path: string) => `https://storage.example.test/view/${path}?signed=1`;
const at = (day: number) => new Date(`2026-02-${String(day).padStart(2, '0')}T00:00:00.000Z`);

describe('홈 요약', () => {
  it('숫자 4개와 최근 소식·모집 중 Co-up·새 동문·최근 사진을 돌려주고, 사진 주소는 한 번에 받는다', async () => {
    const deps = createInMemoryDependencies({
      members: [
        makeApprovedMember(1, { approvedAt: at(1) }),
        makeApprovedMember(2, { approvedAt: at(3) }),
        makeAdminMember(3, { approvedAt: at(2) }),
        makeMember(4),
      ],
      now,
    });
    for (let n = 1; n <= 7; n += 1) await deps.news.save(makeNewsPost(n));
    await deps.news.save(makeInvestmentNews(8));
    await deps.news.save(makeMinimalNewsPost(9, { hiddenAt: now }));
    for (let n = 1; n <= 4; n += 1) await deps.coups.save(makeCoupOpportunity(n, { deadline: `2026-04-1${n}` }));
    await deps.coups.save(makeCoupOpportunity(5, { recruitStatus: 'formed' }));
    await deps.coups.save(makeCoupAchievement(6));
    await deps.photos.save(makeActivityPhoto(1, { createdAt: at(1) }));
    await deps.photos.save(makeMinimalActivityPhoto(2, { createdAt: at(2) }));

    const result = await createViewHomeSummary(deps).execute(viewer);

    expect(result.counts).toEqual({ members: 3, press: 7, investment: 1, coup: 6 });
    expect(result.recentNews.map((item) => item.id)).toEqual(['news-8', 'news-7', 'news-6', 'news-5', 'news-4', 'news-3']);
    expect(result.recentNews[0]).toEqual({
      id: 'news-8',
      kind: 'investment',
      title: '테스트회사8, 시드 투자 유치',
      source: '테스트벤처스8',
      date: '2026-03-08',
      amount: 'Pre-A 10억 원',
      relatedMembers: '회원8(테스트회사8)',
      url: 'https://news.example.test/articles/8',
      summary: '소식8의 요약',
    });
    expect(result.openOpportunities).toEqual([
      {
        id: 'coup-1',
        title: '테스트 컨소시엄 과제 1',
        category: 'consortium',
        recruitStatus: 'open',
        partnerWanted: '센서 제작 가능 기업 1곳',
        program: '테스트 발주기관',
        budget: '총 사업비 6억, 2년',
        deadline: '2026-04-11',
        daysUntilDeadline: 1,
      },
      expect.objectContaining({ id: 'coup-2', daysUntilDeadline: 2 }),
      expect.objectContaining({ id: 'coup-3' }),
    ]);
    expect(result.recentMembers.map((member) => member.id)).toEqual(['member-2', 'member-3', 'member-1']);
    expect(result.recentMembers[0]).toMatchObject({
      name: '회원2',
      cohortLabel: 'Hej 1기 (2026)',
      photoUrl: view('members/member-2/profile.jpg'),
    });
    for (const member of result.recentMembers) {
      for (const key of ['email', 'phone', 'link', 'bio', 'promo', 'photoPath']) expect(member).not.toHaveProperty(key);
    }
    expect(result.recentPhotos).toEqual([
      { id: 'photo-2', eventName: '2026 테스트 송년회', photoUrl: view('activity-photos/member-1/file-2/original.jpg') },
      { id: 'photo-1', eventName: '2026 테스트 송년회', photoUrl: view('activity-photos/member-1/file-1/thumbnail.jpg') },
    ]);
    expect(deps.storage.viewRequests).toHaveLength(1);
  });

  it('아무것도 없으면 0과 빈 목록이고 사진 주소를 요청하지 않는다', async () => {
    const deps = createInMemoryDependencies({ now });
    expect(await createViewHomeSummary(deps).execute({ role: 'admin', memberId: 'member-9' })).toEqual({
      counts: { members: 0, press: 0, investment: 0, coup: 0 },
      recentNews: [],
      openOpportunities: [],
      recentMembers: [],
      recentPhotos: [],
    });
    expect(deps.storage.viewRequests).toEqual([]);
  });
});
