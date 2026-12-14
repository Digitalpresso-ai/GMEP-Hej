import { describe, expect, it } from 'vitest';
import {
  changePasswordRequestSchema,
  loginRequestSchema,
  meResponseSchema,
  passwordResetMailRequestSchema,
  passwordResetRequestSchema,
  signupRequestSchema,
  signupResponseSchema,
  withdrawRequestSchema,
} from '../src/auth';

const signup = {
  name: '회원1',
  cohortId: 'c1',
  email: 'member1@example.test',
  password: 'password1',
  consent: true,
};

describe('signupRequestSchema', () => {
  it('필수 필드만 있는 입력을 통과시킨다', () => {
    expect(signupRequestSchema.parse(signup)).toEqual(signup);
  });
  it('선택 필드를 모두 채운 입력을 통과시킨다', () => {
    const full = {
      ...signup,
      company: '회사1',
      title: '직함1',
      field: '분야1',
      city: '지역1',
      phone: '010-0000-0000',
      link: 'https://example.test',
      bio: '한 줄',
      promo: '소개',
      offer: '역량',
    };
    expect(signupRequestSchema.parse(full)).toEqual(full);
  });
  it.each([
    ['잘못된 이메일', { email: 'member1' }],
    ['짧은 비밀번호', { password: 'short' }],
    ['긴 비밀번호', { password: 'a'.repeat(73) }],
    ['consent false', { consent: false }],
    ['consent 누락', { consent: undefined }],
    ['http 주소', { link: 'http://example.test' }],
    ['이름 길이 초과', { name: 'a'.repeat(51) }],
    ['회사 길이 초과', { company: 'a'.repeat(101) }],
    ['전화 길이 초과', { phone: '1'.repeat(31) }],
    ['소개 길이 초과', { bio: 'a'.repeat(201) }],
    ['협업 역량 길이 초과', { offer: 'a'.repeat(1001) }],
    ['회사·제품 소개 길이 초과', { promo: 'a'.repeat(2001) }],
    ['기수 누락', { cohortId: undefined }],
  ])('%s를 거부한다', (_label, patch) => {
    expect(signupRequestSchema.safeParse({ ...signup, ...patch }).success).toBe(false);
  });
  it('이메일을 정규화하고 선택 필드의 공백과 빈 문자열을 처리한다', () => {
    const parsed = signupRequestSchema.parse({
      ...signup,
      email: ' Member1@Example.test ',
      name: ' 회원1 ',
      company: ' 회사1 ',
      city: '   ',
      link: '',
    });
    expect(parsed.email).toBe('member1@example.test');
    expect(parsed.name).toBe('회원1');
    expect(parsed.company).toBe('회사1');
    expect(parsed.city).toBeUndefined();
    expect(parsed.link).toBeUndefined();
  });
  it('비밀번호의 공백은 그대로 둔다', () => {
    expect(signupRequestSchema.parse({ ...signup, password: ' pass word ' }).password).toBe(' pass word ');
  });
});

describe('loginRequestSchema', () => {
  it('이메일과 비밀번호를 통과시킨다', () => {
    expect(loginRequestSchema.parse({ email: 'member1@example.test', password: 'x' })).toEqual({
      email: 'member1@example.test',
      password: 'x',
    });
  });
  it('이메일 형식 오류와 빈 비밀번호를 거부한다', () => {
    expect(loginRequestSchema.safeParse({ email: 'a', password: 'x' }).success).toBe(false);
    expect(loginRequestSchema.safeParse({ email: 'member1@example.test', password: '' }).success).toBe(false);
  });
});

describe('비밀번호 재설정·변경 요청', () => {
  it('재설정 메일 요청은 이메일만 받는다', () => {
    expect(passwordResetMailRequestSchema.parse({ email: 'member1@example.test' })).toEqual({
      email: 'member1@example.test',
    });
    expect(passwordResetMailRequestSchema.safeParse({ email: 'x' }).success).toBe(false);
  });
  it('새 비밀번호 설정은 토큰과 8자 이상 비밀번호가 필요하다', () => {
    expect(passwordResetRequestSchema.safeParse({ token: 't', newPassword: 'password1' }).success).toBe(true);
    expect(passwordResetRequestSchema.safeParse({ token: '', newPassword: 'password1' }).success).toBe(false);
    expect(passwordResetRequestSchema.safeParse({ token: 't', newPassword: 'short' }).success).toBe(false);
  });
  it('비밀번호 변경은 현재 비밀번호와 새 비밀번호가 필요하다', () => {
    expect(changePasswordRequestSchema.safeParse({ currentPassword: 'old', newPassword: 'password1' }).success).toBe(true);
    expect(changePasswordRequestSchema.safeParse({ currentPassword: '', newPassword: 'password1' }).success).toBe(false);
    expect(changePasswordRequestSchema.safeParse({ currentPassword: 'old', newPassword: 'short' }).success).toBe(false);
  });
});

describe('meResponseSchema', () => {
  it('비로그인은 role만 가진다', () => {
    expect(meResponseSchema.parse({ role: 'anon' })).toEqual({ role: 'anon' });
  });
  it('로그인 상태의 memberId, status, name을 통과시키고 다른 필드는 제외한다', () => {
    const parsed = meResponseSchema.parse({
      role: 'pending',
      memberId: 'm1',
      status: 'pending',
      name: '회원1',
      email: 'member1@example.test',
    });
    expect(parsed).toEqual({ role: 'pending', memberId: 'm1', status: 'pending', name: '회원1' });
  });
  it('알 수 없는 role을 거부한다', () => {
    expect(meResponseSchema.safeParse({ role: 'owner' }).success).toBe(false);
  });
});

describe('signupResponseSchema', () => {
  it('memberId와 status만 내보낸다', () => {
    expect(signupResponseSchema.parse({ memberId: 'm1', status: 'pending', email: 'x@example.test' })).toEqual({
      memberId: 'm1',
      status: 'pending',
    });
  });
});

describe('withdrawRequestSchema', () => {
  it('현재 비밀번호가 있어야 한다', () => {
    expect(withdrawRequestSchema.safeParse({ currentPassword: 'test-password-1' }).success).toBe(true);
    expect(withdrawRequestSchema.safeParse({ currentPassword: '' }).success).toBe(false);
    expect(withdrawRequestSchema.safeParse({}).success).toBe(false);
  });
});
