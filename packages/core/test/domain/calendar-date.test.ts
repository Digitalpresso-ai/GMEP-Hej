import { describe, expect, it } from 'vitest';
import {
  daysBetween,
  isCalendarDate,
  isYearMonth,
  serviceTimeZone,
  toCalendarDate,
  toYearMonth,
} from '../../src/domain/calendar-date';

describe('isCalendarDate', () => {
  it.each(['2026-01-01', '2028-02-29', '2026-12-31'])('%s는 날짜다', (value) => {
    expect(isCalendarDate(value)).toBe(true);
  });

  it.each(['2026-02-30', '2027-02-29', '2026-13-01', '2026-1-01', '2026-01-01T00:00', '0999-01-01', ''])(
    '%s는 날짜가 아니다',
    (value) => {
      expect(isCalendarDate(value)).toBe(false);
    },
  );
});

describe('isYearMonth', () => {
  it('YYYY-MM만 통과시킨다', () => {
    expect(isYearMonth('2026-01')).toBe(true);
    expect(isYearMonth('2026-12')).toBe(true);
    expect(isYearMonth('2026-00')).toBe(false);
    expect(isYearMonth('2026-13')).toBe(false);
    expect(isYearMonth('2026-1')).toBe(false);
    expect(isYearMonth('2026-01-01')).toBe(false);
  });
});

describe('toCalendarDate / toYearMonth', () => {
  it('서비스 시각대(서울) 기준으로 날짜와 월을 정한다', () => {
    expect(serviceTimeZone).toBe('Asia/Seoul');
    // UTC 2026-01-31 15:00은 서울 2026-02-01 00:00이다.
    const instant = new Date('2026-01-31T15:00:00.000Z');
    expect(toCalendarDate(instant)).toBe('2026-02-01');
    expect(toYearMonth(instant)).toBe('2026-02');
    expect(toCalendarDate(new Date('2026-01-31T14:59:59.999Z'))).toBe('2026-01-31');
  });

  it('다른 시각대를 지정할 수 있다', () => {
    const instant = new Date('2026-01-31T15:00:00.000Z');
    expect(toCalendarDate(instant, 'UTC')).toBe('2026-01-31');
    expect(toYearMonth(instant, 'UTC')).toBe('2026-01');
  });
});

describe('daysBetween', () => {
  it('to - from 일수를 돌려준다', () => {
    expect(daysBetween('2026-01-01', '2026-01-01')).toBe(0);
    expect(daysBetween('2026-01-01', '2026-01-11')).toBe(10);
    expect(daysBetween('2026-01-11', '2026-01-01')).toBe(-10);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
  });

  it('날짜가 아니면 RangeError', () => {
    expect(() => daysBetween('2026-02-30', '2026-03-01')).toThrow(RangeError);
  });
});
