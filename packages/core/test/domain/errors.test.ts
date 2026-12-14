import { describe, expect, it } from 'vitest';
import {
  Conflict,
  DomainError,
  Forbidden,
  isDomainError,
  NotFound,
  Unauthenticated,
  Validation,
} from '../../src/domain/errors';

describe('오류 종류', () => {
  it.each([
    [new Unauthenticated(), 'unauthenticated', 'Unauthenticated'],
    [new Forbidden(), 'forbidden', 'Forbidden'],
    [new NotFound(), 'not_found', 'NotFound'],
    [new Validation(), 'validation', 'Validation'],
    [new Conflict(), 'conflict', 'Conflict'],
  ])('%s는 공통 기반 클래스와 code를 가진다', (error, code, name) => {
    expect(error).toBeInstanceOf(DomainError);
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe(code);
    expect(error.name).toBe(name);
    expect(error.message).not.toBe('');
    expect(isDomainError(error)).toBe(true);
  });

  it('Validation은 입력 칸별 문제 목록을 가진다', () => {
    const error = new Validation('이메일 형식이 아닙니다.', [{ path: 'email', message: '형식 오류' }]);
    expect(error.message).toBe('이메일 형식이 아닙니다.');
    expect(error.issues).toEqual([{ path: 'email', message: '형식 오류' }]);
  });

  it('일반 Error는 도메인 오류가 아니다', () => {
    expect(isDomainError(new Error('x'))).toBe(false);
    expect(isDomainError('x')).toBe(false);
  });
});
