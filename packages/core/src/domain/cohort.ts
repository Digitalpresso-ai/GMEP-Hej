export interface Cohort {
  readonly id: string;
  /** 화면 표시 이름. 예: 'Hej 1기 (2026)' */
  label: string;
  /** 오름차순으로 표시한다. */
  sortOrder: number;
}

/** sortOrder 오름차순, 같으면 id 오름차순. 저장소 구현도 이 순서로 돌려준다. */
export function compareCohorts(a: Cohort, b: Cohort): number {
  if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
