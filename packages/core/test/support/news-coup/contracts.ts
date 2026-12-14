import { beforeEach, describe, expect, it } from 'vitest';
import { Conflict } from '../../../src/domain/errors';
import type { MemberRepository } from '../../../src/domain/member-repository';
import type { CoupInterestRepository, CoupRepository } from '../../../src/domain/news-coup/coup-repository';
import type { NewsRepository } from '../../../src/domain/news-coup/news-repository';
import { includingHiddenPosts, visiblePostsOnly } from '../../../src/domain/post';
import { contentContractSeed, type ContentContractFactory } from '../content-contract-seed';
import {
  makeCoupAchievement,
  makeCoupInterest,
  makeCoupOpportunity,
  makeInvestmentNews,
  makeMinimalCoupOpportunity,
  makeMinimalNewsPost,
  makeNewsPost,
} from './fixtures';

// 구현마다 같은 테스트를 실행해 동작을 일치시킨다. 인메모리 구현(core)과 Drizzle 구현(infra)에 실행한다.
// create는 비어 있는 저장소를 만들고 seed의 기수·회원을 저장한 뒤 돌려준다. members는 회원 삭제 규칙 확인에 쓴다.

const at = (day: number, hour = 0) => new Date(Date.UTC(2026, 0, day, hour));

export interface NewsContractSubject {
  readonly news: NewsRepository;
  readonly members: MemberRepository;
}

export function defineNewsRepositoryContract(name: string, create: ContentContractFactory<NewsContractSubject>): void {
  describe(`NewsRepository 계약: ${name}`, () => {
    let repo: NewsRepository;
    let members: MemberRepository;

    beforeEach(async () => {
      ({ news: repo, members } = await create(contentContractSeed));
    });

    it('저장한 소식을 id로 찾는다. 모든 필드가 그대로 돌아온다', async () => {
      const press = makeNewsPost(1, { createdAt: at(2, 3) });
      const investment = makeInvestmentNews(2, { hiddenAt: at(3) });
      await repo.save(press);
      await repo.save(investment);
      expect(await repo.findById('news-1', visiblePostsOnly)).toEqual(press);
      expect(await repo.findById('news-2', includingHiddenPosts)).toEqual(investment);
    });

    it('선택 항목이 없는 소식은 해당 속성 없이 돌아온다', async () => {
      await repo.save(makeMinimalNewsPost(1));
      const found = await repo.findById('news-1', visiblePostsOnly);
      expect(found).toEqual(makeMinimalNewsPost(1));
      for (const key of ['amount', 'relatedMembers', 'url', 'summary'] as const) expect(found?.[key]).toBeUndefined();
    });

    it('같은 id로 저장하면 덮어쓰고, 지운 선택 항목은 없어진다', async () => {
      await repo.save(makeInvestmentNews(1));
      await repo.save(makeMinimalNewsPost(1, { title: '바뀐 제목' }));
      expect(await repo.findById('news-1', visiblePostsOnly)).toEqual(makeMinimalNewsPost(1, { title: '바뀐 제목' }));
      expect(await repo.list(includingHiddenPosts)).toHaveLength(1);
    });

    it('돌려받은 객체를 고쳐도 저장된 값은 바뀌지 않는다', async () => {
      await repo.save(makeNewsPost(1));
      const found = await repo.findById('news-1', visiblePostsOnly);
      found!.title = '바뀐 제목';
      found!.createdAt.setUTCFullYear(2000);
      expect(await repo.findById('news-1', visiblePostsOnly)).toEqual(makeNewsPost(1));
    });

    it('없는 id는 null, 빈 저장소의 목록은 빈 배열', async () => {
      expect(await repo.findById('news-x', includingHiddenPosts)).toBeNull();
      expect(await repo.list(includingHiddenPosts)).toEqual([]);
    });

    it('목록은 compareNews 순서(날짜 최신순 → 늦게 등록한 순 → id)이고 limit만큼 자른다', async () => {
      await repo.save(makeNewsPost(1, { id: 'news-a', date: '2026-01-01' }));
      await repo.save(makeNewsPost(2, { id: 'news-c', date: '2026-02-01', createdAt: at(1) }));
      await repo.save(makeNewsPost(3, { id: 'news-b', date: '2026-02-01', createdAt: at(1) }));
      await repo.save(makeNewsPost(4, { id: 'news-d', date: '2026-02-01', createdAt: at(2) }));
      expect((await repo.list(visiblePostsOnly)).map((p) => p.id)).toEqual(['news-d', 'news-b', 'news-c', 'news-a']);
      expect((await repo.list({ includeHidden: false, limit: 2 })).map((p) => p.id)).toEqual(['news-d', 'news-b']);
    });

    it('숨김 소식은 includeHidden이 false면 목록과 찾기에서 빠진다', async () => {
      await repo.save(makeNewsPost(1));
      await repo.save(makeNewsPost(2, { hiddenAt: at(5) }));
      expect((await repo.list(visiblePostsOnly)).map((p) => p.id)).toEqual(['news-1']);
      expect((await repo.list(includingHiddenPosts)).map((p) => p.id)).toEqual(['news-2', 'news-1']);
      expect(await repo.findById('news-2', visiblePostsOnly)).toBeNull();
      expect((await repo.findById('news-2', includingHiddenPosts))?.hiddenAt).toEqual(at(5));
    });

    it('countByKind는 숨기지 않은 소식을 종류별로 센다', async () => {
      expect(await repo.countByKind()).toEqual({ press: 0, investment: 0 });
      await repo.save(makeNewsPost(1));
      await repo.save(makeNewsPost(2));
      await repo.save(makeInvestmentNews(3));
      await repo.save(makeInvestmentNews(4, { hiddenAt: at(1) }));
      expect(await repo.countByKind()).toEqual({ press: 2, investment: 1 });
    });

    it('삭제한 소식은 찾을 수 없고, 없는 소식 삭제도 성공한다', async () => {
      await repo.save(makeNewsPost(1));
      await repo.delete('news-1');
      expect(await repo.findById('news-1', includingHiddenPosts)).toBeNull();
      await expect(repo.delete('news-1')).resolves.toBeUndefined();
    });

    it('작성자 회원을 삭제하면 소식은 남고 작성자만 null이 된다', async () => {
      await repo.save(makeNewsPost(1, { authorId: 'member-1' }));
      await repo.save(makeNewsPost(2, { authorId: 'member-2' }));
      await members.delete('member-1');
      expect(await repo.findById('news-1', visiblePostsOnly)).toEqual(makeNewsPost(1, { authorId: null }));
      expect((await repo.findById('news-2', visiblePostsOnly))?.authorId).toBe('member-2');
      expect(await repo.countByKind()).toEqual({ press: 2, investment: 0 });
    });
  });
}

export interface CoupContractSubject {
  readonly coups: CoupRepository;
  readonly coupInterests: CoupInterestRepository;
  readonly members: MemberRepository;
}

export function defineCoupRepositoryContract(name: string, create: ContentContractFactory<CoupContractSubject>): void {
  describe(`CoupRepository 계약: ${name}`, () => {
    let repo: CoupRepository;
    let interests: CoupInterestRepository;
    let members: MemberRepository;

    beforeEach(async () => {
      ({ coups: repo, coupInterests: interests, members } = await create(contentContractSeed));
    });

    it('기회와 성과를 저장하고 id로 찾는다. 모든 필드와 파트너 순서가 그대로 돌아온다', async () => {
      const opportunity = makeCoupOpportunity(1, { createdAt: at(2, 5) });
      const achievement = makeCoupAchievement(2, { partnerMemberIds: ['member-3', 'member-1', 'member-2'] });
      await repo.save(opportunity);
      await repo.save(achievement);
      expect(await repo.findById('coup-1', visiblePostsOnly)).toEqual(opportunity);
      expect(await repo.findById('coup-2', visiblePostsOnly)).toEqual(achievement);
    });

    it('선택 항목이 없으면 속성이 없고, 파트너가 없는 성과는 빈 목록·사진 null로 돌아온다', async () => {
      await repo.save(makeMinimalCoupOpportunity(1));
      const achievement = makeCoupAchievement(2, {
        partnerMemberIds: [],
        photoPath: null,
        description: undefined,
        url: undefined,
        externalPartners: undefined,
      });
      await repo.save(achievement);
      const opportunity = await repo.findById('coup-1', visiblePostsOnly);
      expect(opportunity).toEqual(makeMinimalCoupOpportunity(1));
      for (const key of ['description', 'url', 'program', 'deadline', 'ourRole', 'budget'] as const) {
        expect(opportunity && key in opportunity, key).toBe(false);
      }
      const found = await repo.findById('coup-2', visiblePostsOnly);
      expect(found).toEqual({ ...achievement });
      for (const key of ['description', 'url', 'externalPartners'] as const) expect(found && key in found, key).toBe(false);
    });

    it('같은 id로 저장하면 덮어쓴다. 파트너 목록은 새 목록으로 바뀌고 구분이 바뀌어도 된다', async () => {
      await repo.save(makeCoupAchievement(1, { partnerMemberIds: ['member-1', 'member-2'] }));
      await repo.save(makeCoupAchievement(1, { partnerMemberIds: ['member-3'], result: '수주' }));
      expect(await repo.findById('coup-1', visiblePostsOnly)).toMatchObject({ partnerMemberIds: ['member-3'], result: '수주' });

      await repo.save(makeMinimalCoupOpportunity(1));
      expect(await repo.findById('coup-1', visiblePostsOnly)).toEqual(makeMinimalCoupOpportunity(1));
      expect(await repo.listAchievements(includingHiddenPosts)).toEqual([]);
    });

    it('돌려받은 객체를 고쳐도 저장된 값은 바뀌지 않는다', async () => {
      await repo.save(makeCoupAchievement(1));
      const found = await repo.findById('coup-1', visiblePostsOnly);
      if (found?.kind !== 'achievement') throw new Error('성과가 아닙니다');
      found.partnerMemberIds.push('member-3');
      found.title = '바뀐 제목';
      expect(await repo.findById('coup-1', visiblePostsOnly)).toEqual(makeCoupAchievement(1));
    });

    it('listOpportunities는 기회만 compareCoupOpportunities 순서로, 모집 상태와 limit으로 거른다', async () => {
      await repo.save(makeCoupOpportunity(1, { id: 'coup-closed', recruitStatus: 'closed', deadline: '2026-01-01' }));
      await repo.save(makeCoupOpportunity(2, { id: 'coup-nodeadline', deadline: undefined }));
      await repo.save(makeCoupOpportunity(3, { id: 'coup-late', deadline: '2026-05-01' }));
      await repo.save(makeCoupOpportunity(4, { id: 'coup-early', deadline: '2026-04-01' }));
      await repo.save(makeCoupOpportunity(5, { id: 'coup-formed', recruitStatus: 'formed', deadline: '2026-01-01' }));
      await repo.save(makeCoupAchievement(6));
      expect((await repo.listOpportunities(visiblePostsOnly)).map((p) => p.id)).toEqual([
        'coup-early',
        'coup-late',
        'coup-nodeadline',
        'coup-formed',
        'coup-closed',
      ]);
      expect((await repo.listOpportunities({ includeHidden: false, recruitStatus: 'open', limit: 2 })).map((p) => p.id)).toEqual([
        'coup-early',
        'coup-late',
      ]);
      expect((await repo.listOpportunities({ includeHidden: false, recruitStatus: 'formed' })).map((p) => p.id)).toEqual([
        'coup-formed',
      ]);
    });

    it('마감일·모집 상태가 같으면 늦게 등록한 순, 같으면 id 순', async () => {
      await repo.save(makeCoupOpportunity(1, { id: 'coup-b', deadline: '2026-04-01', createdAt: at(1) }));
      await repo.save(makeCoupOpportunity(2, { id: 'coup-a', deadline: '2026-04-01', createdAt: at(1) }));
      await repo.save(makeCoupOpportunity(3, { id: 'coup-c', deadline: '2026-04-01', createdAt: at(2) }));
      expect((await repo.listOpportunities(visiblePostsOnly)).map((p) => p.id)).toEqual(['coup-c', 'coup-a', 'coup-b']);
    });

    it('listAchievements는 성과만 날짜 최신순으로 돌려주고 limit만큼 자른다', async () => {
      await repo.save(makeCoupAchievement(1, { id: 'coup-old', date: '2026-01-01' }));
      await repo.save(makeCoupAchievement(2, { id: 'coup-new', date: '2026-03-01' }));
      await repo.save(makeCoupAchievement(3, { id: 'coup-mid', date: '2026-02-01' }));
      await repo.save(makeCoupOpportunity(4));
      expect((await repo.listAchievements(visiblePostsOnly)).map((p) => p.id)).toEqual(['coup-new', 'coup-mid', 'coup-old']);
      expect((await repo.listAchievements({ includeHidden: false, limit: 1 })).map((p) => p.id)).toEqual(['coup-new']);
    });

    it('숨김 Co-up은 includeHidden이 false면 목록·찾기·수에서 빠진다', async () => {
      await repo.save(makeCoupOpportunity(1));
      await repo.save(makeCoupOpportunity(2, { hiddenAt: at(1) }));
      await repo.save(makeCoupAchievement(3, { hiddenAt: at(1) }));
      await repo.save(makeCoupAchievement(4));
      expect((await repo.listOpportunities(visiblePostsOnly)).map((p) => p.id)).toEqual(['coup-1']);
      expect((await repo.listOpportunities(includingHiddenPosts)).map((p) => p.id)).toHaveLength(2);
      expect((await repo.listAchievements(visiblePostsOnly)).map((p) => p.id)).toEqual(['coup-4']);
      expect(await repo.findById('coup-2', visiblePostsOnly)).toBeNull();
      expect((await repo.findById('coup-2', includingHiddenPosts))?.hiddenAt).toEqual(at(1));
      expect(await repo.countByKind()).toEqual({ opportunity: 1, achievement: 1 });
    });

    it('빈 저장소', async () => {
      expect(await repo.countByKind()).toEqual({ opportunity: 0, achievement: 0 });
      expect(await repo.listOpportunities(includingHiddenPosts)).toEqual([]);
      expect(await repo.findById('coup-x', includingHiddenPosts)).toBeNull();
    });

    it('삭제하면 관심 표시도 함께 지워지고, 없는 Co-up 삭제도 성공한다', async () => {
      await repo.save(makeCoupOpportunity(1));
      await repo.save(makeCoupOpportunity(2));
      await interests.add(makeCoupInterest('coup-1', 'member-2'));
      await interests.add(makeCoupInterest('coup-2', 'member-2'));
      await repo.delete('coup-1');
      expect(await repo.findById('coup-1', includingHiddenPosts)).toBeNull();
      expect(await interests.listByCoup('coup-1')).toEqual([]);
      expect(await interests.listCoupIdsByMember('member-2')).toEqual(['coup-2']);
      await expect(repo.delete('coup-1')).resolves.toBeUndefined();
    });

    it('회원을 삭제하면 그 회원의 Co-up은 남고 작성자가 null, 파트너 연결과 관심 표시는 지워진다', async () => {
      await repo.save(makeCoupOpportunity(1, { authorId: 'member-1' }));
      await repo.save(makeCoupAchievement(2, { authorId: 'member-1', partnerMemberIds: ['member-1', 'member-2'] }));
      await repo.save(makeCoupAchievement(3, { authorId: 'member-2', partnerMemberIds: ['member-2', 'member-1', 'member-3'] }));
      await interests.add(makeCoupInterest('coup-1', 'member-2'));
      await interests.add(makeCoupInterest('coup-3', 'member-1'));

      await members.delete('member-1');

      expect(await repo.findById('coup-1', visiblePostsOnly)).toEqual(makeCoupOpportunity(1, { authorId: null }));
      expect(await repo.findById('coup-2', visiblePostsOnly)).toMatchObject({ authorId: null, partnerMemberIds: ['member-2'] });
      expect(await repo.findById('coup-3', visiblePostsOnly)).toMatchObject({
        authorId: 'member-2',
        partnerMemberIds: ['member-2', 'member-3'],
      });
      expect(await interests.listByCoup('coup-3')).toEqual([]);
      expect((await interests.listByCoup('coup-1')).map((i) => i.memberId)).toEqual(['member-2']);
      expect(await repo.countByKind()).toEqual({ opportunity: 1, achievement: 2 });
    });
  });
}

export function defineCoupInterestRepositoryContract(
  name: string,
  create: ContentContractFactory<CoupContractSubject>,
): void {
  describe(`CoupInterestRepository 계약: ${name}`, () => {
    let repo: CoupInterestRepository;
    let coups: CoupRepository;
    let members: MemberRepository;

    beforeEach(async () => {
      ({ coupInterests: repo, coups, members } = await create(contentContractSeed));
      await coups.save(makeCoupOpportunity(1));
      await coups.save(makeCoupOpportunity(2));
      await coups.save(makeCoupOpportunity(3));
    });

    it('표시한 관심을 확인하고, 관심자 명단은 먼저 표시한 순(같으면 회원 id 순)이다', async () => {
      await repo.add(makeCoupInterest('coup-1', 'member-3', { createdAt: at(2) }));
      await repo.add(makeCoupInterest('coup-1', 'member-2', { createdAt: at(1) }));
      await repo.add(makeCoupInterest('coup-1', 'member-1', { createdAt: at(2) }));
      expect(await repo.exists('coup-1', 'member-2')).toBe(true);
      expect(await repo.exists('coup-2', 'member-2')).toBe(false);
      expect(await repo.listByCoup('coup-1')).toEqual([
        makeCoupInterest('coup-1', 'member-2', { createdAt: at(1) }),
        makeCoupInterest('coup-1', 'member-1', { createdAt: at(2) }),
        makeCoupInterest('coup-1', 'member-3', { createdAt: at(2) }),
      ]);
    });

    it('같은 회원이 두 번 표시하면 Conflict이고 처음 기록이 남는다', async () => {
      await repo.add(makeCoupInterest('coup-1', 'member-1', { createdAt: at(1) }));
      await expect(repo.add(makeCoupInterest('coup-1', 'member-1', { createdAt: at(2) }))).rejects.toBeInstanceOf(Conflict);
      expect(await repo.listByCoup('coup-1')).toEqual([makeCoupInterest('coup-1', 'member-1', { createdAt: at(1) })]);
    });

    it('표시를 해제하고, 표시하지 않은 해제도 성공한다', async () => {
      await repo.add(makeCoupInterest('coup-1', 'member-1'));
      await repo.remove('coup-1', 'member-1');
      expect(await repo.exists('coup-1', 'member-1')).toBe(false);
      await expect(repo.remove('coup-1', 'member-1')).resolves.toBeUndefined();
    });

    it('countByCoups는 요청한 Co-up마다 관심 수를 넣고, 관심이 없으면 0이다', async () => {
      await repo.add(makeCoupInterest('coup-1', 'member-1'));
      await repo.add(makeCoupInterest('coup-1', 'member-2'));
      await repo.add(makeCoupInterest('coup-2', 'member-1'));
      const counts = await repo.countByCoups(['coup-1', 'coup-3']);
      expect([...counts].sort()).toEqual([
        ['coup-1', 2],
        ['coup-3', 0],
      ]);
      expect((await repo.countByCoups([])).size).toBe(0);
    });

    it('listCoupIdsByMember는 회원이 표시한 Co-up id를 오름차순으로 돌려준다', async () => {
      await repo.add(makeCoupInterest('coup-3', 'member-1'));
      await repo.add(makeCoupInterest('coup-1', 'member-1'));
      await repo.add(makeCoupInterest('coup-2', 'member-2'));
      expect(await repo.listCoupIdsByMember('member-1')).toEqual(['coup-1', 'coup-3']);
      expect(await repo.listCoupIdsByMember('member-3')).toEqual([]);
    });

    it('회원을 삭제하면 그 회원의 관심 표시가 지워진다', async () => {
      await repo.add(makeCoupInterest('coup-1', 'member-1'));
      await repo.add(makeCoupInterest('coup-1', 'member-2'));
      await members.delete('member-1');
      expect((await repo.listByCoup('coup-1')).map((i) => i.memberId)).toEqual(['member-2']);
      expect(await repo.listCoupIdsByMember('member-1')).toEqual([]);
    });
  });
}
