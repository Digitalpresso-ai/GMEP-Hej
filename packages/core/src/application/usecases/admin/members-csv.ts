// 회원 목록 CSV를 만드는 순수 함수. 관리자가 엑셀에서 여는 파일이다.

/** 엑셀이 UTF-8로 읽게 하는 바이트 순서 표시 */
export const csvByteOrderMark = '\uFEFF';

// 엑셀·구글 시트는 이 문자로 시작하는 셀을 수식으로 실행한다(CSV 수식 삽입).
const formulaTriggers = ['=', '+', '-', '@', '\t', '\r', '\n'];

/** 수식으로 실행될 수 있는 값 앞에 '를 붙이고, 쉼표·따옴표·줄바꿈이 있으면 따옴표로 감싼다. */
export function escapeCsvCell(value: string): string {
  const safe = formulaTriggers.some((trigger) => value.startsWith(trigger)) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** BOM으로 시작하고 줄은 CRLF로 나눈다(RFC 4180). 마지막 줄 뒤에도 CRLF를 둔다. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  return csvByteOrderMark + rows.map((row) => row.map(escapeCsvCell).join(',') + '\r\n').join('');
}
