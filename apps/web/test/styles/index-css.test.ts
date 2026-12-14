// CSS 파일을 그대로 읽는다. 테스트 환경(jsdom)에서는 CSS import가 빈 문자열이 되고 import.meta.url이 file 주소가 아니다.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, '../../src/styles/index.css'), 'utf8').replace(/\s+/g, ' ');

describe('styles/index.css', () => {
  it('시안의 bob 애니메이션(6초 주기, 위로 10px)을 animate-bob 유틸리티로 등록한다', () => {
    expect(css).toContain('--animate-bob: bob 6s ease-in-out infinite;');
    expect(css).toContain('@keyframes bob { 0%, 100% { margin-top: 0; } 50% { margin-top: -10px; } }');
  });

  it('동작 줄이기를 켜면 모든 애니메이션을 끈다', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \*, \*::before, \*::after \{ animation: none !important;/);
  });
});
