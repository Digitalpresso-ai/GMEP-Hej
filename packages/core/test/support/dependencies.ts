import type { UseCaseConfig } from '../../src/application/usecases/types';
import type { Cohort } from '../../src/domain/cohort';
import type { Member } from '../../src/domain/member';
import {
  FakeAuthGateway,
  FakeFileStorage,
  FixedClock,
  PassThroughUnitOfWork,
  RecordingMailer,
  SequentialIdGenerator,
} from './fake-ports';
import { fixtureCohorts } from './fixtures';
import { InMemoryCohortRepository, InMemoryMemberRepository } from './in-memory-repositories';

export interface InMemoryDependencies {
  readonly members: InMemoryMemberRepository;
  readonly cohorts: InMemoryCohortRepository;
  readonly auth: FakeAuthGateway;
  readonly storage: FakeFileStorage;
  readonly mailer: RecordingMailer;
  readonly clock: FixedClock;
  readonly ids: SequentialIdGenerator;
  readonly unitOfWork: PassThroughUnitOfWork;
  readonly config: UseCaseConfig;
}

export const fixtureConfig: UseCaseConfig = { appOrigin: 'https://app.example.test' };

/** 유스케이스·API 테스트용 저장소와 포트 묶음. 기수는 기본으로 fixtureCohorts를 넣는다. */
export function createInMemoryDependencies(
  seed: { members?: readonly Member[]; cohorts?: readonly Cohort[]; now?: Date } = {},
): InMemoryDependencies {
  const members = new InMemoryMemberRepository(seed.members);
  const cohorts = new InMemoryCohortRepository(seed.cohorts ?? fixtureCohorts);
  return {
    members,
    cohorts,
    auth: new FakeAuthGateway(),
    storage: new FakeFileStorage(),
    mailer: new RecordingMailer(),
    clock: new FixedClock(seed.now),
    ids: new SequentialIdGenerator(),
    unitOfWork: new PassThroughUnitOfWork({ members, cohorts }),
    config: fixtureConfig,
  };
}
