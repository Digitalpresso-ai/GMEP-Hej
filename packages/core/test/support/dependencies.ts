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
import {
  createInMemoryNewsCoupRepositories,
  type InMemoryCoupInterestRepository,
  type InMemoryCoupRepository,
  type InMemoryNewsRepository,
} from './news-coup/in-memory';
import {
  createInMemoryBylawsDuesRepositories,
  type InMemoryBylawsRepository,
  type InMemoryDuesRepository,
} from './bylaws-dues/in-memory';
import { createInMemoryPhotoRepositories, type InMemoryActivityPhotoRepository } from './photos/in-memory';

export interface InMemoryDependencies {
  readonly members: InMemoryMemberRepository;
  readonly cohorts: InMemoryCohortRepository;
  readonly news: InMemoryNewsRepository;
  readonly coups: InMemoryCoupRepository;
  readonly coupInterests: InMemoryCoupInterestRepository;
  readonly photos: InMemoryActivityPhotoRepository;
  readonly bylaws: InMemoryBylawsRepository;
  readonly dues: InMemoryDuesRepository;
  readonly auth: FakeAuthGateway;
  readonly storage: FakeFileStorage;
  readonly mailer: RecordingMailer;
  readonly clock: FixedClock;
  readonly ids: SequentialIdGenerator;
  readonly unitOfWork: PassThroughUnitOfWork;
  readonly config: UseCaseConfig;
}

export const fixtureConfig: UseCaseConfig = { appOrigin: 'https://app.example.test' };

/**
 * 유스케이스·API 테스트용 저장소와 포트 묶음. 기수는 기본으로 fixtureCohorts를 넣는다.
 * 영역별 저장소는 비어 있고, 회원을 삭제하면 DB 외래키 규칙과 같게 게시물 작성자를 비우고 관심 표시 등을 지운다.
 * 테스트 데이터는 만든 뒤 deps.news.save(...)처럼 저장소에 직접 넣는다.
 */
export function createInMemoryDependencies(
  seed: { members?: readonly Member[]; cohorts?: readonly Cohort[]; now?: Date } = {},
): InMemoryDependencies {
  const members = new InMemoryMemberRepository(seed.members);
  const cohorts = new InMemoryCohortRepository(seed.cohorts ?? fixtureCohorts);
  const repositories = {
    members,
    cohorts,
    ...createInMemoryNewsCoupRepositories(members),
    ...createInMemoryPhotoRepositories(members),
    ...createInMemoryBylawsDuesRepositories(members),
  };
  return {
    ...repositories,
    auth: new FakeAuthGateway(),
    storage: new FakeFileStorage(),
    mailer: new RecordingMailer(),
    clock: new FixedClock(seed.now),
    ids: new SequentialIdGenerator(),
    unitOfWork: new PassThroughUnitOfWork(repositories),
    config: fixtureConfig,
  };
}
