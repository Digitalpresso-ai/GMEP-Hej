import { describe, expect, it } from 'vitest';
import { cohortListResponseSchema } from '../src/cohorts';

describe('cohortListResponseSchema', () => {
  it('기수 목록을 통과시키고 알 수 없는 필드를 제외한다', () => {
    const parsed = cohortListResponseSchema.parse([
      { id: 'c1', label: '테스트 1기', sortOrder: 1, internal: 'x' },
    ]);
    expect(parsed).toEqual([{ id: 'c1', label: '테스트 1기', sortOrder: 1 }]);
  });
  it('sortOrder가 정수가 아니면 거부한다', () => {
    expect(cohortListResponseSchema.safeParse([{ id: 'c1', label: 'a', sortOrder: 1.5 }]).success).toBe(false);
  });
});
