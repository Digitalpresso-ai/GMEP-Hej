import type { Cohort } from './cohort';

/** 구현이 지킬 동작은 test/support의 defineCohortRepositoryContract가 기준이다. */
export interface CohortRepository {
  /** compareCohorts 순서(sortOrder 오름차순, 같으면 id 오름차순) */
  list(): Promise<Cohort[]>;
  findById(id: string): Promise<Cohort | null>;
  /** 같은 id가 있으면 덮어쓴다. */
  save(cohort: Cohort): Promise<void>;
  /** 대상이 없어도 성공한다. 회원이 쓰는 기수인지는 유스케이스가 확인한다. */
  delete(id: string): Promise<void>;
}
