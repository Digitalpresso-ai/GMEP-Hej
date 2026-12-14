import { describe, expect, it } from 'vitest';
import { yearMonthSchema } from '../src/bylaws-dues';

describe('yearMonthSchema', () => {
  it('YYYY-MM만 통과시킨다', () => {
    expect(yearMonthSchema.parse('2026-01')).toBe('2026-01');
    for (const value of ['2026-13', '2026-1', '2026-01-01', '']) expect(yearMonthSchema.safeParse(value).success, value).toBe(false);
  });
});
