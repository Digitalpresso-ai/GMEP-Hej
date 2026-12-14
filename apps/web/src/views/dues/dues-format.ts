// 회비 화면과 관리 화면이 함께 쓰는 표시 형식.

/** 50000 → '50,000원' */
export function formatWon(amount: number): string {
  return `${amount.toLocaleString('ko-KR')}원`;
}

/** '2026-02' → '2026년 2월' */
export function yearMonthLabel(month: string): string {
  const [year, value] = month.split('-');
  return `${year}년 ${Number(value)}월`;
}

/**
 * 관리 화면의 월회비 입력('50,000원', '50000', '5만')을 정수(원)로 바꾼다. 숫자로 읽을 수 없으면 null.
 * 서버는 정수만 받으므로 화면에서 먼저 바꿔 보낸다.
 */
export function parseWonInput(input: string): number | null {
  const compact = input.replace(/[\s,]/g, '').replace(/원$/, '');
  const man = /^(\d+)만$/.exec(compact);
  if (man) return Number(man[1]) * 10_000;
  return /^\d+$/.test(compact) ? Number(compact) : null;
}

/** 'YYYY-MM' 기준 앞뒤 달. offset이 음수면 이전 달 */
export function shiftMonth(month: string, offset: number): string {
  const [year, value] = month.split('-').map(Number) as [number, number];
  const index = year * 12 + (value - 1) + offset;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}
