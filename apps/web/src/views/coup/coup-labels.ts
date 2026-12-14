import type { CoupCategory, CoupRecruitStatus } from '@gmep-hej/contracts';

/** 개발 요청서 2절의 순서와 이름 */
export const coupCategoryLabels: Record<CoupCategory, string> = {
  government_support: '정부지원사업',
  rnd: 'R&D·연구과제',
  consortium: '컨소시엄·공동입찰',
  exhibition: '전시회 공동 참가',
  poc: '실증·PoC 현장',
  global_expansion: '해외 진출 공동 추진',
  joint_ir: '공동 IR·데모데이',
  talent: '전문가·인력 연결',
  other: '기타',
};

export const coupCategoryOrder = Object.keys(coupCategoryLabels) as CoupCategory[];

export const recruitStatusLabels: Record<CoupRecruitStatus, string> = {
  open: '모집 중',
  formed: '구성 완료',
  closed: '마감',
};

/** 시안 dday: 마감일까지 남은 일수의 표시. 마감일이 없으면 빈 문자열 */
export function ddayText(days: number | null): string {
  if (days === null) return '';
  if (days < 0) return '마감일 지남';
  if (days === 0) return '오늘 마감';
  return `D-${days}`;
}
