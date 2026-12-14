import { describe, expect, it } from 'vitest';
import { loginRequestSchema, loginResponseSchema, signupRequestSchema } from '../src/auth';
import { MESSAGES } from '../src/common';
import {
  photoUploadRequestSchema,
  photoUploadResponseSchema,
  setPhotoRequestSchema,
  setPhotoResponseSchema,
} from '../src/members';

const firstMessages = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) => {
  const fields: Record<string, string> = {};
  for (const issue of result.error?.issues ?? []) fields[issue.path.map(String).join('.')] ??= issue.message;
  return fields;
};

describe('입력 오류 문구', () => {
  it('가입 입력의 오류를 한국어로 알려 준다', () => {
    const result = signupRequestSchema.safeParse({
      name: '',
      cohortId: '',
      email: 'member1',
      password: 'short',
      consent: false,
      company: 'a'.repeat(101),
      link: 'http://example.test',
    });
    expect(result.success).toBe(false);
    expect(firstMessages(result)).toEqual({
      name: MESSAGES.required,
      cohortId: '기수를 선택해 주세요.',
      email: MESSAGES.email,
      password: MESSAGES.password,
      consent: MESSAGES.consent,
      company: '100자 이하로 입력해 주세요.',
      link: MESSAGES.httpsUrl,
    });
  });

  it('필드가 빠져도 한국어 문구를 낸다', () => {
    const result = loginRequestSchema.safeParse({});
    expect(firstMessages(result)).toEqual({ email: MESSAGES.email, password: MESSAGES.required });
  });

  it('문구에 영어 기본 문구가 섞이지 않는다', () => {
    const result = signupRequestSchema.safeParse({ name: 1, cohortId: 2, email: 3, password: 4, consent: 'yes' });
    for (const message of Object.values(firstMessages(result))) {
      expect(message).toMatch(/[가-힣]/);
    }
  });
});

describe('loginResponseSchema', () => {
  it('/me와 같은 모양을 내보낸다', () => {
    expect(loginResponseSchema.parse({ role: 'approved', memberId: 'm1', status: 'approved', name: '회원1' })).toEqual({
      role: 'approved',
      memberId: 'm1',
      status: 'approved',
      name: '회원1',
    });
  });
});

describe('사진 업로드 스키마', () => {
  it('허용한 형식만 받는다', () => {
    expect(photoUploadRequestSchema.parse({ contentType: 'image/webp' })).toEqual({ contentType: 'image/webp' });
    const result = photoUploadRequestSchema.safeParse({ contentType: 'image/gif' });
    expect(firstMessages(result)).toEqual({ contentType: 'JPG, PNG, WebP 사진만 올릴 수 있습니다.' });
  });
  it('업로드 주소 응답은 path와 url만 내보낸다', () => {
    expect(photoUploadResponseSchema.parse({ path: 'members/m1/p.jpg', url: 'https://example.test/u', token: 't' })).toEqual({
      path: 'members/m1/p.jpg',
      url: 'https://example.test/u',
    });
  });
  it('사진 지정은 경로나 null을 받는다', () => {
    expect(setPhotoRequestSchema.parse({ path: null })).toEqual({ path: null });
    expect(setPhotoRequestSchema.safeParse({ path: '' }).success).toBe(false);
    expect(setPhotoResponseSchema.parse({ photoUrl: null })).toEqual({ photoUrl: null });
  });
});
