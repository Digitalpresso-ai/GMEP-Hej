/** 'YYYY-MM-DD' → 'YYYY.MM.DD'(시안 표기) */
export function dotDate(date: string): string {
  return date.replace(/-/g, '.');
}

/** 서비스 기준 시각대(Asia/Seoul)의 오늘 날짜 'YYYY-MM-DD'. 날짜 칸의 기본값이다. */
export function todayInSeoul(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    now,
  );
}
