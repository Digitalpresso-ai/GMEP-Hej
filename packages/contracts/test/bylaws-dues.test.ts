import { describe, expect, it } from 'vitest';
import {
  BYLAWS_DUES_MESSAGES,
  BYLAWS_TEXT_MAX_LENGTH,
  adminCohortListResponseSchema,
  bylawsResponseSchema,
  cohortLabelRequestSchema,
  duesPaymentListResponseSchema,
  duesPaymentParamsSchema,
  duesViewResponseSchema,
  reorderCohortsRequestSchema,
  reviseBylawsRequestSchema,
  setDuesPaymentRequestSchema,
  updateDuesSettingsRequestSchema,
  yearMonthSchema,
} from '../src/bylaws-dues';

const firstMessages = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) => {
  const fields: Record<string, string> = {};
  for (const issue of result.error?.issues ?? []) fields[issue.path.map(String).join('.')] ??= issue.message;
  return fields;
};

const settings = {
  monthlyAmountWon: 50_000,
  dueDescription: null,
  bankName: '테스트은행',
  accountHolder: '테스트 동문회',
  accountNumber: '000-0000-0000',
  depositorNameRule: null,
  notice: null,
  updatedAt: '2026-01-01T00:00:00.000Z',
};
const rate = { month: '2026-01', memberCount: 4, paidCount: 1, percent: 25 };

describe('yearMonthSchema', () => {
  it('YYYY-MM만 통과시키고 한국어 문구를 낸다', () => {
    expect(yearMonthSchema.parse('2026-01')).toBe('2026-01');
    for (const value of ['2026-13', '2026-1', '2026-01-01', '', 202601]) {
      const result = yearMonthSchema.safeParse(value);
      expect(result.success, String(value)).toBe(false);
      expect(result.error?.issues[0]?.message).toBe(BYLAWS_DUES_MESSAGES.yearMonth);
    }
  });
});

describe('정관 스키마', () => {
  it('개정 요청: 본문 앞뒤 공백을 지우고 빈 개정 내역 표기는 값 없음으로 둔다', () => {
    expect(reviseBylawsRequestSchema.parse({ text: '  제1조(명칭) 본회\n', revisionNote: ' ', baseVersion: 0 })).toEqual({
      text: '제1조(명칭) 본회',
      baseVersion: 0,
    });
  });

  it('개정 요청: 빈 본문, 상한 초과, 판 번호 누락을 거부한다', () => {
    expect(firstMessages(reviseBylawsRequestSchema.safeParse({ text: ' \n ' }))).toEqual({
      text: BYLAWS_DUES_MESSAGES.bylawsText,
      baseVersion: BYLAWS_DUES_MESSAGES.baseVersion,
    });
    const long = reviseBylawsRequestSchema.safeParse({ text: 'a'.repeat(BYLAWS_TEXT_MAX_LENGTH + 1), baseVersion: 1 });
    expect(firstMessages(long)).toEqual({ text: '정관 전문은 50,000자 이하로 입력해 주세요.' });
    expect(reviseBylawsRequestSchema.safeParse({ text: 'a', baseVersion: -1 }).success).toBe(false);
    expect(reviseBylawsRequestSchema.safeParse({ text: 'a', baseVersion: 1, revisionNote: 'a'.repeat(101) }).success).toBe(false);
  });

  it('응답: 블록 종류별 필드만 남긴다', () => {
    const parsed = bylawsResponseSchema.parse({
      version: 1,
      text: '제1장 총칙',
      revisionNote: null,
      revisedAt: '2026-01-01T00:00:00.000Z',
      articleCount: 1,
      revisedBy: 'm1',
      blocks: [
        { type: 'chapter', number: 1, title: '총칙' },
        { type: 'article', number: 1, subNumber: null, heading: '제1조', title: '명칭', body: '본문', extra: 'x' },
        { type: 'paragraph', body: '문단' },
      ],
    });
    expect(parsed).not.toHaveProperty('revisedBy');
    expect(parsed.blocks[1]).not.toHaveProperty('extra');
  });
});

describe('회비 스키마', () => {
  it('회비 안내 응답은 본인 납부 여부와 집계만 내보낸다', () => {
    const parsed = duesViewResponseSchema.parse({
      month: '2026-01',
      settings: { ...settings, updatedBy: 'm3' },
      hasAccount: true,
      mine: { paid: true, paidAt: '2026-01-05T00:00:00.000Z' },
      rate,
      members: [{ memberId: 'm2', paid: true }],
    });
    expect(parsed).not.toHaveProperty('members');
    expect(parsed.settings).not.toHaveProperty('updatedBy');
  });

  it('설정 저장: 빈 문자열은 지우고 월회비는 0 이상의 정수만 받는다', () => {
    expect(
      updateDuesSettingsRequestSchema.parse({ monthlyAmountWon: 0, bankName: '', accountHolder: '', accountNumber: '', notice: ' 안내 ' }),
    ).toEqual({ monthlyAmountWon: 0, notice: '안내' });
    for (const monthlyAmountWon of [-1, 1.5, '50000', undefined, 10_000_001]) {
      expect(updateDuesSettingsRequestSchema.safeParse({ monthlyAmountWon }).success, String(monthlyAmountWon)).toBe(false);
    }
    expect(firstMessages(updateDuesSettingsRequestSchema.safeParse({ monthlyAmountWon: -1 }))).toEqual({
      monthlyAmountWon: BYLAWS_DUES_MESSAGES.monthlyAmount,
    });
  });

  it('설정 저장: 계좌는 은행·예금주·계좌번호를 모두 넣거나 모두 비운다', () => {
    const result = updateDuesSettingsRequestSchema.safeParse({ monthlyAmountWon: 50_000, accountNumber: '000-0000' });
    expect(firstMessages(result)).toEqual({
      bankName: BYLAWS_DUES_MESSAGES.accountIncomplete,
      accountHolder: BYLAWS_DUES_MESSAGES.accountIncomplete,
    });
    expect(
      updateDuesSettingsRequestSchema.safeParse({
        monthlyAmountWon: 50_000,
        bankName: '테스트은행',
        accountHolder: '테스트 동문회',
        accountNumber: '000-0000',
      }).success,
    ).toBe(true);
  });

  it('납부 현황은 연락처를 내보내지 않는다', () => {
    const parsed = duesPaymentListResponseSchema.parse({
      month: '2026-01',
      rate,
      members: [
        { memberId: 'm2', name: '회원2', company: null, cohortLabel: '1기', paid: false, paidAt: null, email: 'm2@example.test' },
      ],
    });
    expect(parsed.members[0]).not.toHaveProperty('email');
  });

  it('납부 표시: 경로의 월 형식과 본문의 납부 여부를 확인한다', () => {
    expect(duesPaymentParamsSchema.safeParse({ month: 'sample-month', memberId: 'm1' }).success).toBe(false);
    expect(duesPaymentParamsSchema.parse({ month: '2026-01', memberId: 'm1' })).toEqual({ month: '2026-01', memberId: 'm1' });
    expect(firstMessages(setDuesPaymentRequestSchema.safeParse({}))).toEqual({ paid: BYLAWS_DUES_MESSAGES.paid });
  });
});

describe('기수 관리 스키마', () => {
  it('기수 이름은 앞뒤 공백을 지우고 1~30자', () => {
    expect(cohortLabelRequestSchema.parse({ label: ' Hej 3기 (2028) ' })).toEqual({ label: 'Hej 3기 (2028)' });
    expect(firstMessages(cohortLabelRequestSchema.safeParse({ label: ' ' }))).toEqual({ label: BYLAWS_DUES_MESSAGES.cohortLabel });
    expect(firstMessages(cohortLabelRequestSchema.safeParse({ label: 'a'.repeat(31) }))).toEqual({ label: '30자 이하로 입력해 주세요.' });
  });

  it('순서 변경은 ID 목록이 필요하다', () => {
    expect(reorderCohortsRequestSchema.safeParse({ cohortIds: [] }).success).toBe(false);
    expect(reorderCohortsRequestSchema.safeParse({}).success).toBe(false);
    expect(reorderCohortsRequestSchema.parse({ cohortIds: ['c2', 'c1'] })).toEqual({ cohortIds: ['c2', 'c1'] });
  });

  it('기수 목록 항목은 회원 수를 포함한다', () => {
    const item = { id: 'c1', label: '1기', sortOrder: 1, memberCount: 2, approvedCount: 1 };
    expect(adminCohortListResponseSchema.parse([item])).toEqual([item]);
    expect(adminCohortListResponseSchema.safeParse([{ ...item, memberCount: -1 }]).success).toBe(false);
  });
});
