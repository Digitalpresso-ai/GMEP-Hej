import { describe, expect, it } from 'vitest';
import { createCoupPost, pickCoupContent, updateCoupPost } from '../../../src/domain/news-coup/coup-content';
import { makeCoupAchievement, makeCoupOpportunity } from '../../support/news-coup/fixtures';

const createdAt = new Date('2026-05-01T00:00:00.000Z');

describe('pickCoupContent', () => {
  it('기회는 기회 항목만, 값이 있는 선택 항목만 복사한다', () => {
    const input = {
      kind: 'opportunity' as const,
      title: '과제',
      category: 'rnd' as const,
      recruitStatus: 'open' as const,
      partnerWanted: '파트너',
      budget: undefined,
      result: '섞인 값',
      authorId: 'member-9',
    };
    expect(pickCoupContent(input)).toEqual({
      kind: 'opportunity',
      title: '과제',
      category: 'rnd',
      recruitStatus: 'open',
      partnerWanted: '파트너',
    });
  });

  it('성과는 함께한 동문 목록을 복사해 원본과 분리한다', () => {
    const partnerMemberIds = ['member-1'];
    const content = pickCoupContent({
      kind: 'achievement',
      title: '성과',
      result: '선정',
      date: '2026-03-01',
      partnerMemberIds,
      photoPath: null,
      externalPartners: '테스트대학교',
    });
    partnerMemberIds.push('member-2');
    expect(content).toEqual({
      kind: 'achievement',
      title: '성과',
      result: '선정',
      date: '2026-03-01',
      partnerMemberIds: ['member-1'],
      photoPath: null,
      externalPartners: '테스트대학교',
    });
  });
});

describe('createCoupPost / updateCoupPost', () => {
  it('새 글은 숨김이 아니고 작성자와 생성 시각을 받는다', () => {
    const post = createCoupPost({
      id: 'coup-9',
      authorId: 'member-2',
      createdAt,
      content: { kind: 'opportunity', title: '과제', category: 'poc', recruitStatus: 'formed', partnerWanted: '현장' },
    });
    expect(post).toEqual({
      id: 'coup-9',
      kind: 'opportunity',
      title: '과제',
      category: 'poc',
      recruitStatus: 'formed',
      partnerWanted: '현장',
      authorId: 'member-2',
      hiddenAt: null,
      createdAt,
    });
  });

  it('수정은 작성자·숨김·생성 시각을 유지하고 생략한 선택 항목을 지운다', () => {
    const hiddenAt = new Date('2026-06-01T00:00:00.000Z');
    const post = makeCoupOpportunity(1, { authorId: null, hiddenAt });
    const updated = updateCoupPost(post, {
      kind: 'opportunity',
      title: '바뀐 과제',
      category: 'other',
      recruitStatus: 'closed',
      partnerWanted: '바뀐 파트너',
    });
    expect(updated).toEqual({
      id: post.id,
      kind: 'opportunity',
      title: '바뀐 과제',
      category: 'other',
      recruitStatus: 'closed',
      partnerWanted: '바뀐 파트너',
      authorId: null,
      hiddenAt,
      createdAt: post.createdAt,
    });
  });

  it('구분을 바꾸려 하면 RangeError', () => {
    const post = makeCoupAchievement(1);
    expect(() =>
      updateCoupPost(post, { kind: 'opportunity', title: 't', category: 'rnd', recruitStatus: 'open', partnerWanted: 'p' }),
    ).toThrow(RangeError);
  });
});
