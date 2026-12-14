import type { Cohort } from '../../src/domain/cohort';
import type { Member } from '../../src/domain/member';
import { fixtureCohorts, makeAdminMember, makeApprovedMember } from './fixtures';

/**
 * 소식·Co-up·사진·정관·회비 계약 테스트가 참조하는 기수와 회원.
 * 외래키가 있는 구현은 계약 테스트마다 비운 저장소에 cohorts, members 순서로 먼저 저장해 둔다.
 * member-1·member-2는 승인 동문, member-3은 관리자다.
 */
export interface ContentContractSeed {
  readonly cohorts: readonly Cohort[];
  readonly members: readonly Member[];
}

export const contentContractSeed: ContentContractSeed = {
  cohorts: fixtureCohorts,
  members: [makeApprovedMember(1), makeApprovedMember(2), makeAdminMember(3)],
};

export type ContentContractFactory<T> = (seed: ContentContractSeed) => T | Promise<T>;
