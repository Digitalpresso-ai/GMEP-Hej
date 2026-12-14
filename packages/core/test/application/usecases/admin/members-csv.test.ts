import { describe, expect, it } from 'vitest';
import { csvByteOrderMark, escapeCsvCell, toCsv } from '../../../../src/application/usecases/admin/members-csv';

describe('CSV 셀', () => {
  it('일반 값은 그대로 둔다', () => {
    expect(escapeCsvCell('회원1')).toBe('회원1');
    expect(escapeCsvCell('010-0000-0001')).toBe('010-0000-0001');
    expect(escapeCsvCell('')).toBe('');
  });

  it.each([
    ['=', '=HYPERLINK("https://example.test")', `"'=HYPERLINK(""https://example.test"")"`],
    ['+', '+1+1', "'+1+1"],
    ['-', '-2+3', "'-2+3"],
    ['@', '@SUM(A1)', "'@SUM(A1)"],
    ['탭', '\t=1', "'\t=1"],
    ['줄바꿈', '\n=1', `"'\n=1"`],
    ['CR', '\r=1', `"'\r=1"`],
  ])('%s로 시작하면 앞에 작은따옴표를 붙인다', (_label, value, expected) => {
    expect(escapeCsvCell(value)).toBe(expected);
  });

  it('쉼표·따옴표·줄바꿈이 있으면 따옴표로 감싸고 안의 따옴표는 두 번 쓴다', () => {
    expect(escapeCsvCell('서울, 강남')).toBe('"서울, 강남"');
    expect(escapeCsvCell('테스트 "회사"')).toBe('"테스트 ""회사"""');
    expect(escapeCsvCell('첫 줄\n둘째 줄')).toBe('"첫 줄\n둘째 줄"');
  });

  it('가운데의 수식 문자는 그대로 둔다', () => {
    expect(escapeCsvCell('a=b')).toBe('a=b');
    expect(escapeCsvCell('member1@example.test')).toBe('member1@example.test');
  });
});

describe('CSV 본문', () => {
  it('BOM으로 시작하고 줄마다 CRLF로 끝난다', () => {
    const csv = toCsv([
      ['이름', '회사'],
      ['회원1', '테스트회사, 1'],
    ]);
    expect(csv.startsWith(csvByteOrderMark)).toBe(true);
    expect(csv).toBe('\uFEFF이름,회사\r\n회원1,"테스트회사, 1"\r\n');
  });

  it('행이 없으면 BOM만 있다', () => {
    expect(toCsv([])).toBe('\uFEFF');
  });
});
