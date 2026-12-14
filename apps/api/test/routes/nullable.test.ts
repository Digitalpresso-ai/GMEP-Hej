import { describe, expect, it } from 'vitest';
import { isoOrNull, orNull, withNulls } from '../../src/routes/nullable';

describe('orNull / withNulls', () => {
  it('undefined만 null로 바꾸고 다른 값은 그대로 둔다', () => {
    expect(orNull(undefined)).toBeNull();
    expect(orNull('')).toBe('');
    expect(orNull(0)).toBe(0);
  });

  it('고른 키만 남기고 없는 속성은 null로 채운다', () => {
    const source: { a?: string; b?: string; c: number } = { a: 'x', c: 1 };

    expect(withNulls(source, ['a', 'b'])).toEqual({ a: 'x', b: null });
  });

  it('isoOrNull은 Date를 ISO 문자열로 바꾸고 값이 없으면 null', () => {
    expect(isoOrNull(new Date('2026-01-01T00:00:00.000Z'))).toBe('2026-01-01T00:00:00.000Z');
    expect(isoOrNull(null)).toBeNull();
  });
});
