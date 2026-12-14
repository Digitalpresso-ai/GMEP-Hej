import type { BylawsRepository } from '../../domain/bylaws-dues/bylaws-repository';
import type { DuesRepository } from '../../domain/bylaws-dues/dues-repository';
import type { CohortRepository } from '../../domain/cohort-repository';
import type { MemberRepository } from '../../domain/member-repository';
import type { CoupInterestRepository, CoupRepository } from '../../domain/news-coup/coup-repository';
import type { NewsRepository } from '../../domain/news-coup/news-repository';
import type { ActivityPhotoRepository } from '../../domain/photos/activity-photo-repository';

/**
 * 한 트랜잭션 안에서 쓰는 저장소 묶음. UseCaseDependencies와 API의 AppDeps가 이 묶음을 그대로 포함한다.
 * 저장소를 추가하면 여기와 infra의 createDrizzleRepositories, core/test/support의 createInMemoryDependencies에 추가한다.
 */
export interface TransactionRepositories {
  readonly members: MemberRepository;
  readonly cohorts: CohortRepository;
  readonly news: NewsRepository;
  readonly coups: CoupRepository;
  readonly coupInterests: CoupInterestRepository;
  readonly photos: ActivityPhotoRepository;
  readonly bylaws: BylawsRepository;
  readonly dues: DuesRepository;
}

export interface UnitOfWork {
  /** work가 오류를 발생시키면 그 안의 변경을 모두 되돌리고 같은 오류를 다시 발생시킨다. */
  run<T>(work: (repositories: TransactionRepositories) => Promise<T>): Promise<T>;
}
