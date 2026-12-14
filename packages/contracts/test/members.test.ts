import { describe, expect, it } from 'vitest';
import {
  memberCardSchema,
  memberListResponseSchema,
  memberProfileSchema,
  myApplicationResponseSchema,
  updateMyApplicationRequestSchema,
} from '../src/members';

const card = {
  id: 'm1',
  name: '회원1',
  cohortId: 'c1',
  cohortLabel: '테스트 1기',
  company: '회사1',
  title: null,
  field: null,
  city: null,
  offer: null,
  photoUrl: null,
};

describe('memberCardSchema', () => {
  it('연락처와 저장소 경로가 섞인 객체에서 해당 필드를 제외한다', () => {
    const parsed = memberCardSchema.parse({
      ...card,
      email: 'member1@example.test',
      phone: '010-0000-0000',
      link: 'https://example.test',
      photoPath: 'private/m1.jpg',
      bio: '소개',
      promo: '홍보',
      isAdmin: true,
      status: 'approved',
    });
    expect(parsed).toEqual(card);
    for (const key of ['email', 'phone', 'link', 'photoPath', 'bio', 'promo', 'isAdmin', 'status']) {
      expect(parsed).not.toHaveProperty(key);
    }
  });
  it('명부 목록의 모든 항목에서 연락처를 제외한다', () => {
    const parsed = memberListResponseSchema.parse([
      { ...card, email: 'member1@example.test', phone: '1' },
      { ...card, id: 'm2', link: 'https://example.test' },
    ]);
    expect(parsed).toHaveLength(2);
    for (const item of parsed) {
      expect(item).not.toHaveProperty('email');
      expect(item).not.toHaveProperty('phone');
      expect(item).not.toHaveProperty('link');
    }
  });
});

describe('memberProfileSchema', () => {
  const profile = {
    ...card,
    email: 'member1@example.test',
    phone: null,
    link: 'https://example.test',
    bio: null,
    promo: null,
  };
  it('연락처를 포함하고 photoPath는 제외한다', () => {
    const parsed = memberProfileSchema.parse({ ...profile, photoPath: 'p', isAdmin: true });
    expect(parsed).toEqual(profile);
  });
});

describe('myApplicationResponseSchema', () => {
  const mine = {
    ...card,
    email: 'member1@example.test',
    phone: null,
    link: null,
    bio: null,
    promo: null,
    status: 'pending',
    isAdmin: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    approvedAt: null,
  };
  it('본인 레코드를 통과시킨다', () => {
    expect(myApplicationResponseSchema.parse(mine)).toEqual(mine);
  });
  it('날짜 형식이 ISO 8601이 아니면 거부한다', () => {
    expect(myApplicationResponseSchema.safeParse({ ...mine, createdAt: '2026/01/01' }).success).toBe(false);
  });
  it('알 수 없는 status를 거부한다', () => {
    expect(myApplicationResponseSchema.safeParse({ ...mine, status: 'banned' }).success).toBe(false);
  });
});

describe('updateMyApplicationRequestSchema', () => {
  it('필수 필드만 있어도 통과시킨다', () => {
    expect(updateMyApplicationRequestSchema.parse({ name: '회원1', cohortId: 'c1' })).toEqual({
      name: '회원1',
      cohortId: 'c1',
    });
  });
  it('공백을 제거하고 빈 문자열을 값 없음으로 처리한다', () => {
    const parsed = updateMyApplicationRequestSchema.parse({
      name: ' 회원1 ',
      cohortId: 'c1',
      company: '  회사1 ',
      phone: '',
      link: '  ',
    });
    expect(parsed.name).toBe('회원1');
    expect(parsed.company).toBe('회사1');
    expect(parsed.phone).toBeUndefined();
    expect(parsed.link).toBeUndefined();
  });
  it('email, password, consent는 결과에서 제외한다', () => {
    const parsed = updateMyApplicationRequestSchema.parse({
      name: '회원1',
      cohortId: 'c1',
      email: 'member1@example.test',
      password: 'password1',
      consent: true,
    });
    expect(parsed).not.toHaveProperty('email');
    expect(parsed).not.toHaveProperty('password');
    expect(parsed).not.toHaveProperty('consent');
  });
  it('이름이 비었거나 50자를 넘으면 거부한다', () => {
    expect(updateMyApplicationRequestSchema.safeParse({ name: ' ', cohortId: 'c1' }).success).toBe(false);
    expect(updateMyApplicationRequestSchema.safeParse({ name: 'a'.repeat(51), cohortId: 'c1' }).success).toBe(false);
  });
  it('필드별 길이 한도를 검사한다', () => {
    const base = { name: '회원1', cohortId: 'c1' };
    const limits = { company: 100, title: 100, field: 100, city: 100, phone: 30, bio: 200, offer: 1000, promo: 2000 };
    for (const [key, max] of Object.entries(limits)) {
      expect(updateMyApplicationRequestSchema.safeParse({ ...base, [key]: 'a'.repeat(max) }).success).toBe(true);
      expect(updateMyApplicationRequestSchema.safeParse({ ...base, [key]: 'a'.repeat(max + 1) }).success).toBe(false);
    }
  });
  it('http 주소를 거부한다', () => {
    expect(
      updateMyApplicationRequestSchema.safeParse({ name: '회원1', cohortId: 'c1', link: 'http://example.test' }).success,
    ).toBe(false);
  });
});
