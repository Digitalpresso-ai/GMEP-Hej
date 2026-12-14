import { describe, expect, it } from 'vitest';
import { formatWon, parseWonInput, shiftMonth, yearMonthLabel } from '../../src/views/dues/dues-format';
import { filterBlocks, splitHighlight } from '../../src/views/bylaws/bylaws-filter';

describe('회비 표시 형식', () => {
  it('원 단위 쉼표와 월 이름', () => {
    expect(formatWon(50_000)).toBe('50,000원');
    expect(formatWon(0)).toBe('0원');
    expect(yearMonthLabel('2026-02')).toBe('2026년 2월');
  });

  it('월회비 입력을 정수로 읽는다', () => {
    expect(parseWonInput('50,000원')).toBe(50_000);
    expect(parseWonInput(' 30000 ')).toBe(30_000);
    expect(parseWonInput('5만원')).toBe(50_000);
    for (const value of ['', '오만원', '-1', '1.5']) expect(parseWonInput(value), value).toBeNull();
  });

  it('달을 앞뒤로 옮긴다', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-05', -11)).toBe('2025-06');
  });
});

describe('정관 검색', () => {
  const blocks = [
    { type: 'chapter', number: 1, title: '총칙' },
    { type: 'article', number: 1, subNumber: null, heading: '제1조', title: '명칭', body: '본회' },
    { type: 'chapter', number: 2, title: '회비' },
    { type: 'paragraph', body: '안내' },
  ] as const;

  it('core의 filterBylaws와 같은 규칙으로 거른다', () => {
    expect(filterBlocks([...blocks], '명칭').map((b) => b.id)).toEqual(['bylaws-0', 'bylaws-1']);
    expect(filterBlocks([...blocks], '회비').map((b) => b.id)).toEqual(['bylaws-2']);
    expect(filterBlocks([...blocks], ' ')).toHaveLength(4);
  });

  it('대소문자를 무시해 강조 부분을 나눈다', () => {
    expect(splitHighlight('GMEP gmep 회비', 'gmep')).toEqual([
      { text: 'GMEP', hit: true },
      { text: ' ', hit: false },
      { text: 'gmep', hit: true },
      { text: ' 회비', hit: false },
    ]);
    expect(splitHighlight('본문', '')).toEqual([{ text: '본문', hit: false }]);
  });
});
