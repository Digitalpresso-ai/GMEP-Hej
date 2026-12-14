// 시각대가 없는 날짜 값. 게시물 날짜, 마감일, 회비 월은 사용자가 고른 달력 값이라 Date로 바꾸지 않고 문자열로 둔다.

/** 'YYYY-MM-DD' */
export type CalendarDate = string;

/** 'YYYY-MM' */
export type YearMonth = string;

/** 서비스 기준 시각대. "오늘"과 "이번 달"은 이 시각대로 정한다. */
export const serviceTimeZone = 'Asia/Seoul';

const calendarDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
const yearMonthPattern = /^(\d{4})-(0[1-9]|1[0-2])$/;
const dayMilliseconds = 24 * 60 * 60 * 1000;

/** 형식과 실제 날짜(2월 30일 같은 값 거부)를 함께 확인한다. */
export function isCalendarDate(value: string): boolean {
  const match = calendarDatePattern.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1000) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isYearMonth(value: string): boolean {
  const match = yearMonthPattern.exec(value);
  return match !== null && Number(match[1]) >= 1000;
}

function datePartsIn(instant: Date, timeZone: string): { year: string; month: string; day: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return { year: value('year').padStart(4, '0'), month: value('month'), day: value('day') };
}

/** 시각을 시각대의 달력 날짜로 바꾼다. 유스케이스는 Clock.now()를 넘겨 "오늘"을 얻는다. */
export function toCalendarDate(instant: Date, timeZone: string = serviceTimeZone): CalendarDate {
  const { year, month, day } = datePartsIn(instant, timeZone);
  return `${year}-${month}-${day}`;
}

export function toYearMonth(instant: Date, timeZone: string = serviceTimeZone): YearMonth {
  const { year, month } = datePartsIn(instant, timeZone);
  return `${year}-${month}`;
}

function utcMilliseconds(date: CalendarDate): number {
  if (!isCalendarDate(date)) throw new RangeError(`날짜 형식이 아닙니다: ${date}`);
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(year, month - 1, day);
}

/** to - from 일수. to가 앞이면 음수다. */
export function daysBetween(from: CalendarDate, to: CalendarDate): number {
  return Math.round((utcMilliseconds(to) - utcMilliseconds(from)) / dayMilliseconds);
}
