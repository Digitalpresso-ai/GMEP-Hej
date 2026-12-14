import type { BylawsRevision } from '../../../src/domain/bylaws-dues/bylaws';
import type { DuesPayment, DuesSettings } from '../../../src/domain/bylaws-dues/dues';
import { fixtureDate } from '../fixtures';

/** 짧은 가짜 정관 */
export const fixtureBylawsText = [
  '제1장 총칙',
  '제1조(명칭) 본 모임은 테스트 동문회라 칭한다.',
  '제2조(목적) 본회는 회원 간 교류를 목적으로 한다.',
  '제2장 재정',
  '제3조(회비) 회비는 월 단위로 낸다.',
  '1. 회비는 매월 낸다.',
  '2. 금액은 총회에서 정한다.',
  '부칙',
  '1. 본 정관은 공포한 날부터 시행한다.',
].join('\n');

/** 개정한 관리자는 member-3 */
export function makeBylawsRevision(version: number, overrides: Partial<BylawsRevision> = {}): BylawsRevision {
  return {
    version,
    text: `${fixtureBylawsText}\n2. 테스트 ${version}판`,
    revisionNote: `2026.01.0${Math.min(version, 9)} 테스트 ${version}판`,
    revisedAt: new Date(fixtureDate.getTime() + version * 60_000),
    revisedBy: 'member-3',
    ...overrides,
  };
}

/** 선택 항목을 모두 채운 회비 안내. 계좌 정보는 가짜 값이다. 저장한 관리자는 member-3 */
export function makeDuesSettings(overrides: Partial<DuesSettings> = {}): DuesSettings {
  return {
    monthlyAmountWon: 50_000,
    dueDescription: '매월 10일까지',
    bankName: '테스트은행',
    accountHolder: '테스트 동문회(총무)',
    accountNumber: '000-0000-0000-00',
    depositorNameRule: '이름+회사',
    notice: '신규 가입자는 승인 후 한 달 안에 납부',
    updatedAt: fixtureDate,
    updatedBy: 'member-3',
    ...overrides,
  };
}

/** 금액만 있는 회비 안내(계좌 개설 전) */
export function makeMinimalDuesSettings(overrides: Partial<DuesSettings> = {}): DuesSettings {
  return { monthlyAmountWon: 50_000, updatedAt: fixtureDate, updatedBy: 'member-3', ...overrides };
}

/** member-{n}의 2026-01 납부 기록. 표시한 관리자는 member-3 */
export function makeDuesPayment(n: number, overrides: Partial<DuesPayment> = {}): DuesPayment {
  return {
    id: `dues-${n}`,
    month: '2026-01',
    memberId: `member-${n}`,
    paidAt: fixtureDate,
    markedBy: 'member-3',
    ...overrides,
  };
}
