import type { YearMonth } from '../calendar-date';

/** 개발 요청서 2절의 월회비. 관리자가 회비 안내를 저장하기 전에 보여 줄 값이다. */
export const defaultMonthlyDuesWon = 50_000;

/** 관리 화면의 회비 안내 설정 항목. 값이 없는 선택 항목은 속성이 없다. */
export interface DuesSettingsFields {
  /** 월회비(원). 0 이상의 정수 */
  monthlyAmountWon: number;
  /** 납부 기한 표기. 예: '매월 10일까지' */
  dueDescription?: string;
  bankName?: string;
  accountHolder?: string;
  accountNumber?: string;
  /** 입금자명 규칙. 예: '이름+회사' */
  depositorNameRule?: string;
  /** 안내 문구 */
  notice?: string;
}

export interface DuesSettings extends DuesSettingsFields {
  updatedAt: Date;
  /** 저장한 관리자의 회원 ID. 그 관리자가 탈퇴하면 null */
  updatedBy: string | null;
}

export const duesSettingsOptionalFieldNames = [
  'dueDescription',
  'bankName',
  'accountHolder',
  'accountNumber',
  'depositorNameRule',
  'notice',
] as const satisfies readonly (keyof DuesSettingsFields)[];

/** 계좌가 아직 없으면 회비 화면은 계좌 안내 대신 "곧 안내" 문구를 보여 준다(시안). */
export function hasDuesAccount(settings: DuesSettingsFields | null): boolean {
  return settings?.accountNumber !== undefined;
}

/**
 * 한 회원의 한 달 납부 기록. 관리자가 입금을 확인하고 표시한다.
 * 회원이 탈퇴하면 memberId만 null이 되고 월·납부 사실은 결산 집계를 위해 남는다.
 */
export interface DuesPayment {
  readonly id: string;
  readonly month: YearMonth;
  readonly memberId: string | null;
  readonly paidAt: Date;
  /** 표시한 관리자의 회원 ID. 그 관리자가 탈퇴하면 null */
  readonly markedBy: string | null;
}

export interface DuesPaymentRate {
  readonly month: YearMonth;
  /** 대상 회원 수(보통 승인 동문 전체) */
  readonly memberCount: number;
  /** 대상 회원 중 그 달 납부 기록이 있는 수 */
  readonly paidCount: number;
  /** 0~100 정수(반올림). 대상이 없으면 0 */
  readonly percent: number;
}

/**
 * 특정 월의 납부율(시안의 renderDues). 대상 회원 목록에 없는 기록(탈퇴, 승인 취소)과 다른 달 기록은 세지 않는다.
 */
export function duesPaymentRate(
  month: YearMonth,
  memberIds: readonly string[],
  payments: readonly DuesPayment[],
): DuesPaymentRate {
  const members = new Set(memberIds);
  const paid = new Set(
    payments.filter((p) => p.month === month && p.memberId !== null && members.has(p.memberId)).map((p) => p.memberId),
  );
  const memberCount = members.size;
  const paidCount = paid.size;
  return { month, memberCount, paidCount, percent: memberCount === 0 ? 0 : Math.round((paidCount / memberCount) * 100) };
}
