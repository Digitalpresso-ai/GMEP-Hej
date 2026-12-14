import { describe, expect, it } from 'vitest';
import {
  compareCoupAchievements,
  compareCoupInterests,
  compareCoupOpportunities,
  coupCategories,
  coupCategoryLabels,
  coupKindLabels,
  coupRecruitStatusLabels,
  coupRecruitStatuses,
  daysUntilDeadline,
  isCoupAchievement,
  isCoupOpportunity,
} from '../../../src/domain/news-coup/coup';
import { makeCoupAchievement, makeCoupInterest, makeCoupOpportunity } from '../../support/news-coup/fixtures';

describe('Co-up 값 목록', () => {
  it('카테고리는 개발 요청서의 9종이다', () => {
    expect(coupCategories.map((c) => coupCategoryLabels[c])).toEqual([
      '정부지원사업',
      'R&D·연구과제',
      '컨소시엄·공동입찰',
      '전시회 공동 참가',
      '실증·PoC 현장',
      '해외 진출 공동 추진',
      '공동 IR·데모데이',
      '전문가·인력 연결',
      '기타',
    ]);
  });

  it('모집 상태 3종과 구분 2종', () => {
    expect(coupRecruitStatuses.map((s) => coupRecruitStatusLabels[s])).toEqual(['모집 중', '구성 완료', '마감']);
    expect(coupKindLabels).toEqual({ opportunity: '함께할 기회', achievement: '함께 해낸 성과' });
  });

  it('구분으로 타입을 좁힌다', () => {
    expect(isCoupOpportunity(makeCoupOpportunity(1))).toBe(true);
    expect(isCoupAchievement(makeCoupOpportunity(1))).toBe(false);
    expect(isCoupAchievement(makeCoupAchievement(2))).toBe(true);
  });
});

describe('daysUntilDeadline', () => {
  it('남은 일수. 0은 오늘 마감, 음수는 지난 마감일', () => {
    expect(daysUntilDeadline('2026-03-11', '2026-03-01')).toBe(10);
    expect(daysUntilDeadline('2026-03-01', '2026-03-01')).toBe(0);
    expect(daysUntilDeadline('2026-02-28', '2026-03-01')).toBe(-1);
    expect(daysUntilDeadline('2027-01-01', '2026-12-31')).toBe(1);
  });
});

describe('compareCoupOpportunities', () => {
  it('모집 중 → 구성 완료 → 마감, 같으면 마감일 이른 순(없으면 뒤), 같으면 늦게 등록한 순, id 순', () => {
    const early = new Date('2026-01-01T00:00:00Z');
    const late = new Date('2026-01-02T00:00:00Z');
    const posts = [
      makeCoupOpportunity(1, { id: 'closed', recruitStatus: 'closed', deadline: '2026-01-01' }),
      makeCoupOpportunity(2, { id: 'formed', recruitStatus: 'formed', deadline: '2026-01-01' }),
      makeCoupOpportunity(3, { id: 'open-no-deadline', recruitStatus: 'open', deadline: undefined }),
      makeCoupOpportunity(4, { id: 'open-late', recruitStatus: 'open', deadline: '2026-05-01' }),
      makeCoupOpportunity(5, { id: 'open-early-b', recruitStatus: 'open', deadline: '2026-04-01', createdAt: early }),
      makeCoupOpportunity(6, { id: 'open-early-c', recruitStatus: 'open', deadline: '2026-04-01', createdAt: late }),
      makeCoupOpportunity(7, { id: 'open-early-a', recruitStatus: 'open', deadline: '2026-04-01', createdAt: early }),
    ];
    expect([...posts].sort(compareCoupOpportunities).map((p) => p.id)).toEqual([
      'open-early-c',
      'open-early-a',
      'open-early-b',
      'open-late',
      'open-no-deadline',
      'formed',
      'closed',
    ]);
  });
});

describe('compareCoupAchievements', () => {
  it('성과 날짜 최신순, 같으면 늦게 등록한 순, id 순', () => {
    const posts = [
      makeCoupAchievement(1, { id: 'old', date: '2026-01-01' }),
      makeCoupAchievement(2, { id: 'new-b', date: '2026-02-01' }),
      makeCoupAchievement(3, { id: 'new-a', date: '2026-02-01' }),
      makeCoupAchievement(4, { id: 'new-later', date: '2026-02-01', createdAt: new Date('2026-03-01T00:00:00Z') }),
    ];
    expect([...posts].sort(compareCoupAchievements).map((p) => p.id)).toEqual(['new-later', 'new-a', 'new-b', 'old']);
  });
});

describe('compareCoupInterests', () => {
  it('먼저 표시한 순, 같으면 회원 id 순', () => {
    const interests = [
      makeCoupInterest('coup-1', 'member-2', { createdAt: new Date('2026-01-02T00:00:00Z') }),
      makeCoupInterest('coup-1', 'member-3', { createdAt: new Date('2026-01-01T00:00:00Z') }),
      makeCoupInterest('coup-1', 'member-1', { createdAt: new Date('2026-01-01T00:00:00Z') }),
    ];
    expect([...interests].sort(compareCoupInterests).map((i) => i.memberId)).toEqual(['member-1', 'member-3', 'member-2']);
  });
});
