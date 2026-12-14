import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../src/common';
import {
  coupAchievementSchema,
  coupCategorySchema,
  coupInputSchema,
  coupInterestedMemberSchema,
  coupKindSchema,
  coupOpportunitySchema,
  coupPhotoUploadRequestSchema,
  coupRecruitStatusSchema,
  homeSummaryResponseSchema,
  isCalendarDateString,
  NEWS_COUP_MESSAGES,
  newsInputSchema,
  newsItemSchema,
  newsKindSchema,
} from '../src/news-coup';

const firstMessages = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) => {
  const fields: Record<string, string> = {};
  for (const issue of result.error?.issues ?? []) fields[issue.path.map(String).join('.') || '_'] ??= issue.message;
  return fields;
};

describe('소식·Co-up 값 목록', () => {
  it('정해진 값만 통과시킨다', () => {
    expect(newsKindSchema.parse('investment')).toBe('investment');
    expect(newsKindSchema.safeParse('invest').success).toBe(false);
    expect(coupKindSchema.options).toEqual(['opportunity', 'achievement']);
    expect(coupCategorySchema.options).toHaveLength(9);
    expect(coupCategorySchema.safeParse('support').success).toBe(false);
    expect(coupRecruitStatusSchema.options).toEqual(['open', 'formed', 'closed']);
  });
});

describe('isCalendarDateString', () => {
  it.each([
    ['2026-02-28', true],
    ['2028-02-29', true],
    ['2026-02-29', false],
    ['2026-13-01', false],
    ['2026-1-01', false],
    ['0999-01-01', false],
  ])('%s → %s', (value, expected) => {
    expect(isCalendarDateString(value)).toBe(expected);
  });
});

describe('newsInputSchema', () => {
  it('앞뒤 공백을 지우고 빈 선택 항목은 값 없음으로 바꾼다', () => {
    expect(
      newsInputSchema.parse({
        kind: 'press',
        title: ' 제목 ',
        source: '매체',
        date: '2026-03-01',
        amount: '',
        relatedMembers: ' 회원1(테스트회사) ',
        url: '',
        summary: '  ',
      }),
    ).toEqual({ kind: 'press', title: '제목', source: '매체', date: '2026-03-01', relatedMembers: '회원1(테스트회사)' });
  });

  it('필수·길이·주소·날짜 오류를 한국어로 알려 준다', () => {
    const result = newsInputSchema.safeParse({
      kind: 'invest',
      title: '',
      source: 'a'.repeat(61),
      date: '2026-02-30',
      url: 'http://news.example.test',
      summary: 'a'.repeat(301),
    });
    expect(firstMessages(result)).toEqual({
      kind: NEWS_COUP_MESSAGES.newsKind,
      title: MESSAGES.required,
      source: '60자 이하로 입력해 주세요.',
      date: NEWS_COUP_MESSAGES.date,
      url: MESSAGES.httpsUrl,
      summary: '300자 이하로 입력해 주세요.',
    });
  });

  it('빠진 필드도 한국어 문구를 낸다', () => {
    for (const message of Object.values(firstMessages(newsInputSchema.safeParse({})))) expect(message).toMatch(/[가-힣]/);
  });
});

describe('coupInputSchema', () => {
  it('기회의 모집 상태 기본값은 모집 중이다', () => {
    expect(
      coupInputSchema.parse({ kind: 'opportunity', title: '과제', category: 'rnd', partnerWanted: '파트너', deadline: '' }),
    ).toEqual({ kind: 'opportunity', title: '과제', category: 'rnd', recruitStatus: 'open', partnerWanted: '파트너' });
  });

  it('성과는 함께한 동문이 한 명 이상이어야 하고, 사진 경로는 생략(유지)·null(지움)·경로를 받는다', () => {
    const base = { kind: 'achievement', title: '성과', result: '선정', date: '2026-03-01' };
    expect(coupInputSchema.parse({ ...base, partnerMemberIds: ['m1'] })).toEqual({ ...base, partnerMemberIds: ['m1'] });
    expect(coupInputSchema.parse({ ...base, partnerMemberIds: ['m1'], photoPath: null })).toMatchObject({ photoPath: null });
    expect(coupInputSchema.safeParse({ ...base, partnerMemberIds: ['m1'], photoPath: '' }).success).toBe(false);
    expect(firstMessages(coupInputSchema.safeParse({ ...base, partnerMemberIds: [] }))).toEqual({
      partnerMemberIds: NEWS_COUP_MESSAGES.partners,
    });
  });

  it('기회의 필수 항목과 길이 오류를 알려 준다', () => {
    const result = coupInputSchema.safeParse({
      kind: 'opportunity',
      title: '',
      category: 'x',
      partnerWanted: 'a'.repeat(301),
      budget: 'a'.repeat(41),
      url: 'ftp://x',
    });
    expect(firstMessages(result)).toEqual({
      title: MESSAGES.required,
      category: NEWS_COUP_MESSAGES.category,
      partnerWanted: '300자 이하로 입력해 주세요.',
      budget: '40자 이하로 입력해 주세요.',
      url: MESSAGES.httpsUrl,
    });
  });

  it('구분이 없거나 틀리면 한국어 문구를 낸다', () => {
    for (const input of [{}, { kind: 'seek' }]) {
      const messages = Object.values(firstMessages(coupInputSchema.safeParse(input)));
      expect(messages).toEqual([NEWS_COUP_MESSAGES.coupKind]);
    }
  });
});

const person = { id: 'm1', name: '회원1', company: null, photoUrl: null };

describe('응답 스키마', () => {
  it('소식 항목은 스키마에 없는 작성자 ID·숨김 시각을 뺀다', () => {
    const item = {
      id: 'n1',
      kind: 'press',
      title: '제목',
      source: '매체',
      date: '2026-03-01',
      amount: null,
      relatedMembers: null,
      url: null,
      summary: null,
      author: { id: 'm1', name: '회원1', company: '테스트회사' },
      createdAt: '2026-03-01T00:00:00.000Z',
      canEdit: false,
    };
    const parsed = newsItemSchema.parse({ ...item, authorId: 'm1', hiddenAt: null, author: { ...item.author, email: 'member1@example.test' } });
    expect(parsed).toEqual(item);
  });

  it('성과는 사진 저장소 경로와 함께한 동문의 연락처를 내보내지 않는다', () => {
    const achievement = {
      id: 'c1',
      kind: 'achievement',
      title: '성과',
      result: '선정',
      date: '2026-03-01',
      description: null,
      url: null,
      externalPartners: null,
      partners: [person],
      photoUrl: 'https://storage.example.test/view/x',
      author: null,
      createdAt: '2026-03-01T00:00:00.000Z',
      canEdit: true,
    };
    const parsed = coupAchievementSchema.parse({
      ...achievement,
      photoPath: 'coup-photos/m1/f.jpg',
      partnerMemberIds: ['m1'],
      partners: [{ ...person, phone: '010-0000-0000', photoPath: 'members/m1/p.jpg' }],
    });
    expect(parsed).toEqual(achievement);
  });

  it('기회는 남은 일수가 정수이거나 null이다', () => {
    const opportunity = {
      id: 'c2',
      kind: 'opportunity',
      title: '과제',
      category: 'rnd',
      recruitStatus: 'open',
      partnerWanted: '파트너',
      program: null,
      deadline: null,
      ourRole: null,
      budget: null,
      description: null,
      url: null,
      author: person,
      createdAt: '2026-03-01T00:00:00.000Z',
      interestCount: 0,
      interestedByMe: false,
      daysUntilDeadline: null,
      canEdit: false,
      isMine: false,
    };
    expect(coupOpportunitySchema.parse(opportunity)).toEqual(opportunity);
    expect(coupOpportunitySchema.safeParse({ ...opportunity, daysUntilDeadline: 1.5 }).success).toBe(false);
  });

  it('관심자는 이름·회사·직함만 있다', () => {
    const member = { memberId: 'm1', name: '회원1', company: null, title: '대표', interestedAt: '2026-03-01T00:00:00.000Z' };
    expect(coupInterestedMemberSchema.parse({ ...member, email: 'member1@example.test', phone: '1' })).toEqual(member);
  });

  it('홈 요약의 새 동문은 명부 카드 필드만 있다', () => {
    const card = {
      id: 'm1',
      name: '회원1',
      cohortId: 'c1',
      cohortLabel: '테스트 1기',
      company: null,
      title: null,
      field: null,
      city: null,
      offer: null,
      photoUrl: null,
    };
    const parsed = homeSummaryResponseSchema.parse({
      counts: { members: 1, press: 0, investment: 0, coup: 0 },
      recentNews: [],
      openOpportunities: [],
      recentMembers: [{ ...card, email: 'member1@example.test', phone: '1', photoPath: 'members/m1/p.jpg' }],
      recentPhotos: [{ id: 'p1', eventName: '행사', photoUrl: null, path: 'activity-photos/x' }],
    });
    expect(parsed.recentMembers).toEqual([card]);
    expect(parsed.recentPhotos).toEqual([{ id: 'p1', eventName: '행사', photoUrl: null }]);
  });

  it('성과 사진 업로드는 허용한 형식만 받는다', () => {
    expect(coupPhotoUploadRequestSchema.safeParse({ contentType: 'image/gif' }).success).toBe(false);
    expect(coupPhotoUploadRequestSchema.parse({ contentType: 'image/png' })).toEqual({ contentType: 'image/png' });
  });
});
