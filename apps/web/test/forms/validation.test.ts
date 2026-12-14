import { loginRequestSchema, signupRequestSchema } from '@gmep-hej/contracts';
import { describe, expect, it } from 'vitest';
import { ApiError, FALLBACK_MESSAGE } from '../../src/api/client';
import { failureOf, validate } from '../../src/forms/validation';

describe('validate', () => {
  it('성공하면 스키마가 다듬은 값을 돌려준다', () => {
    expect(validate(loginRequestSchema, { email: ' A@Example.test ', password: 'x' })).toEqual({
      ok: true,
      data: { email: 'a@example.test', password: 'x' },
    });
  });

  it('칸마다 첫 번째 contracts 오류 문구를 돌려준다', () => {
    const result = validate(signupRequestSchema, { name: '', cohortId: '', email: 'x', password: 'short', consent: false, link: 'http://a.test' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toMatchObject({
      name: '값을 입력해 주세요.',
      cohortId: '기수를 선택해 주세요.',
      email: '이메일 형식을 확인해 주세요.',
      password: '비밀번호는 8자 이상 72자 이하로 입력해 주세요.',
      consent: '개인정보 수집·이용에 동의해 주세요.',
      link: 'https:// 로 시작하는 주소만 입력할 수 있습니다.',
    });
  });
});

describe('failureOf', () => {
  it('검증 오류의 fields는 칸으로, 그 밖의 오류는 문구로 나눈다', () => {
    expect(failureOf(new ApiError('validation', '확인', 422, { email: '중복' }))).toEqual({ fields: { email: '중복' }, message: null });
    expect(failureOf(new ApiError('forbidden', '권한이 없습니다.', 403))).toEqual({ fields: {}, message: '권한이 없습니다.' });
    expect(failureOf(new Error('boom'))).toEqual({ fields: {}, message: FALLBACK_MESSAGE });
  });
});
