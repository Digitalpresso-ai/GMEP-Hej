import { describe, expect, it } from 'vitest';
import { applyKeystrokes } from '../../src/ops/terminal-input';

describe('applyKeystrokes', () => {
  it('Enter까지의 글자를 값으로 모은다', () => {
    expect(applyKeystrokes('', 'abc')).toEqual({ value: 'abc', done: false, cancelled: false });
    expect(applyKeystrokes('abc', 'de\r')).toEqual({ value: 'abcde', done: true, cancelled: false });
  });

  it('Backspace는 한 글자, Ctrl+U는 전체를 지운다', () => {
    expect(applyKeystrokes('abc', '\u007f').value).toBe('ab');
    expect(applyKeystrokes('abc', '\u0015x').value).toBe('x');
  });

  it('Ctrl+C와 빈 값에서의 Ctrl+D는 취소다', () => {
    expect(applyKeystrokes('abc', '\u0003')).toEqual({ value: '', done: true, cancelled: true });
    expect(applyKeystrokes('', '\u0004')).toEqual({ value: '', done: true, cancelled: true });
    expect(applyKeystrokes('a', '\u0004').done).toBe(false);
  });

  it('붙여넣기 표시와 방향키 escape 문자열은 값에 넣지 않는다', () => {
    expect(applyKeystrokes('', '\u001b[200~postgresql://x\u001b[201~').value).toBe('postgresql://x');
    expect(applyKeystrokes('ab', '\u001b[D\u001b[A').value).toBe('ab');
  });
});
