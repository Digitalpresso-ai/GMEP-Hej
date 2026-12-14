import type { TransactionRepositories, UnitOfWork } from '@gmep-hej/core';
import type { Database } from './database';
import { DrizzleActivityPhotoRepository } from './repositories/activity-photo-repository';
import { DrizzleBylawsRepository } from './repositories/bylaws-repository';
import { DrizzleCohortRepository } from './repositories/cohort-repository';
import { DrizzleCoupInterestRepository, DrizzleCoupRepository } from './repositories/coup-repository';
import { DrizzleDuesRepository } from './repositories/dues-repository';
import { DrizzleMemberRepository } from './repositories/member-repository';
import { DrizzleNewsRepository } from './repositories/news-repository';

/** 같은 연결(또는 같은 트랜잭션)을 쓰는 저장소 묶음을 만든다. 저장소를 추가하면 여기에도 추가한다. */
export function createDrizzleRepositories(db: Database): TransactionRepositories {
  return {
    members: new DrizzleMemberRepository(db),
    cohorts: new DrizzleCohortRepository(db),
    news: new DrizzleNewsRepository(db),
    coups: new DrizzleCoupRepository(db),
    coupInterests: new DrizzleCoupInterestRepository(db),
    photos: new DrizzleActivityPhotoRepository(db),
    bylaws: new DrizzleBylawsRepository(db),
    dues: new DrizzleDuesRepository(db),
  };
}

export class DrizzleUnitOfWork implements UnitOfWork {
  constructor(private readonly db: Database) {}

  /** work가 오류를 발생시키면 Drizzle이 rollback한 뒤 같은 오류를 다시 발생시킨다. */
  run<T>(work: (repositories: TransactionRepositories) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(createDrizzleRepositories(tx)));
  }
}
