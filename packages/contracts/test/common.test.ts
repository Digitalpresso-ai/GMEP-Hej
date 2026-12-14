import { describe, expect, it } from 'vitest';
import {
  boundedString,
  emailSchema,
  errorBodySchema,
  httpsUrlSchema,
  optionalHttpsUrl,
  optionalText,
  passwordSchema,
} from '../src/common';

describe('emailSchema', () => {
  it('앞뒤 공백을 제거하고 소문자로 바꾼다', () => {
    expect(emailSchema.parse('  Member1@Example.test ')).toBe('member1@example.test');
  });
  it('잘못된 이메일을 거부한다', () => {
    expect(emailSchema.safeParse('member1').success).toBe(false);
    expect(emailSchema.safeParse('member1@').success).toBe(false);
  });
});

describe('passwordSchema', () => {
  it('8자 이상 72자 이하를 통과시킨다', () => {
    expect(passwordSchema.safeParse('a'.repeat(8)).success).toBe(true);
    expect(passwordSchema.safeParse('a'.repeat(72)).success).toBe(true);
  });
  it('7자 이하와 73자 이상을 거부한다', () => {
    expect(passwordSchema.safeParse('a'.repeat(7)).success).toBe(false);
    expect(passwordSchema.safeParse('a'.repeat(73)).success).toBe(false);
  });
});

describe('httpsUrlSchema', () => {
  it('https 주소를 통과시킨다', () => {
    expect(httpsUrlSchema.parse('https://example.test/a')).toBe('https://example.test/a');
  });
  it('http 주소와 다른 형식을 거부한다', () => {
    expect(httpsUrlSchema.safeParse('http://example.test').success).toBe(false);
    expect(httpsUrlSchema.safeParse('example.test').success).toBe(false);
    expect(httpsUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
  });
});

describe('optionalText', () => {
  const schema = optionalText(5);
  it('공백을 제거한다', () => {
    expect(schema.parse('  abc ')).toBe('abc');
  });
  it('빈 문자열과 공백만 있는 문자열을 값 없음으로 처리한다', () => {
    expect(schema.parse('')).toBeUndefined();
    expect(schema.parse('   ')).toBeUndefined();
  });
  it('생략을 허용하고 길이 초과를 거부한다', () => {
    expect(schema.parse(undefined)).toBeUndefined();
    expect(schema.safeParse('abcdef').success).toBe(false);
  });
});

describe('optionalHttpsUrl', () => {
  it('빈 문자열을 값 없음으로 처리하고 https 주소는 통과시킨다', () => {
    expect(optionalHttpsUrl.parse(' ')).toBeUndefined();
    expect(optionalHttpsUrl.parse(undefined)).toBeUndefined();
    expect(optionalHttpsUrl.parse(' https://example.test ')).toBe('https://example.test');
  });
  it('http 주소를 거부한다', () => {
    expect(optionalHttpsUrl.safeParse('http://example.test').success).toBe(false);
  });
});

describe('boundedString', () => {
  it('공백 제거 후 길이를 검사한다', () => {
    const s = boundedString(1, 3);
    expect(s.parse(' ab ')).toBe('ab');
    expect(s.safeParse('   ').success).toBe(false);
    expect(s.safeParse('abcd').success).toBe(false);
  });
});

describe('errorBodySchema', () => {
  it('fields가 있는 검증 오류를 통과시킨다', () => {
    const body = { code: 'validation', message: '입력을 확인해 주세요.', fields: { email: '형식 오류' } };
    expect(errorBodySchema.parse(body)).toEqual(body);
  });
  it('알 수 없는 code를 거부한다', () => {
    expect(errorBodySchema.safeParse({ code: 'teapot', message: 'x' }).success).toBe(false);
  });
});
