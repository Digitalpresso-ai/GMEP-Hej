import { describe, expect, it } from 'vitest';
import { coupCategorySchema, coupKindSchema, coupRecruitStatusSchema, newsKindSchema } from '../src/news-coup';

describe('소식·Co-up 값 목록', () => {
  it('정해진 값만 통과시킨다', () => {
    expect(newsKindSchema.parse('investment')).toBe('investment');
    expect(newsKindSchema.safeParse('invest').success).toBe(false);
    expect(coupKindSchema.options).toEqual(['opportunity', 'achievement']);
    expect(coupCategorySchema.options).toHaveLength(9);
    expect(coupCategorySchema.safeParse('support').success).toBe(false);
    expect(coupRecruitStatusSchema.options).toEqual(['open', 'formed', 'closed']);
  });
});
