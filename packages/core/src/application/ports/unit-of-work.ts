import type { CohortRepository } from '../../domain/cohort-repository';
import type { MemberRepository } from '../../domain/member-repository';

/** 한 트랜잭션 안에서 쓰는 저장소 묶음. 저장소를 추가하면 여기에도 추가한다. */
export interface TransactionRepositories {
  readonly members: MemberRepository;
  readonly cohorts: CohortRepository;
}

export interface UnitOfWork {
  /** work가 오류를 발생시키면 그 안의 변경을 모두 되돌리고 같은 오류를 다시 발생시킨다. */
  run<T>(work: (repositories: TransactionRepositories) => Promise<T>): Promise<T>;
}
