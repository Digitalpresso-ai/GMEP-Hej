import type { BylawsRevision } from './bylaws';

/** 구현이 지킬 동작은 test/support의 defineBylawsRepositoryContract가 기준이다. */
export interface BylawsRepository {
  /** version이 가장 큰 판. 판이 없으면 null */
  findLatest(): Promise<BylawsRevision | null>;
  findByVersion(version: number): Promise<BylawsRevision | null>;
  /** 모든 판. version 내림차순(최신 판이 먼저) */
  listRevisions(): Promise<BylawsRevision[]>;
  /** 판을 추가한다. 같은 version이 이미 있으면 Conflict(다른 관리자가 먼저 개정한 경우). 기존 판은 바꾸지 않는다. */
  add(revision: BylawsRevision): Promise<void>;
}
