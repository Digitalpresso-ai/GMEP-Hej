import type { NewsKind } from '@gmep-hej/contracts';

/** 시안 KINDS: 종류 이름과 종류별 입력 칸 문구 */
export const newsKindText: Record<NewsKind, { label: string; source: string; sourcePlaceholder: string; titlePlaceholder: string }> = {
  press: { label: '언론보도', source: '매체', sourcePlaceholder: '예: 테스트신문', titlePlaceholder: '예: ○○사, 건설현장 AI로 해외 진출' },
  investment: { label: '투자유치', source: '투자사', sourcePlaceholder: '예: ○○벤처스', titlePlaceholder: '예: ○○사, 시드 투자 유치' },
};

/** '2026-03-01' → '2026.03.01' */
export function dotDate(date: string): string {
  return date.replace(/-/g, '.');
}

/** 시안 safeUrl: https:// 주소만 링크로 쓴다. */
export function safeHttpsUrl(url: string | null | undefined): string | undefined {
  return url && /^https:\/\//i.test(url) ? url : undefined;
}

/** 시안 memberName: 이름(회사). 탈퇴한 동문은 작성자가 null이다. */
export function personLabel(person: { name: string; company: string | null } | null): string {
  if (person === null) return '탈퇴한 동문';
  return person.company ? `${person.name}(${person.company})` : person.name;
}

/** 서비스 기준 시각대(서울)의 오늘 'YYYY-MM-DD'. 등록 폼의 날짜 기본값이다. */
export function todayInSeoul(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
