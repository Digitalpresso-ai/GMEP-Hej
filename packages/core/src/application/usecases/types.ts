import type { CohortRepository } from '../../domain/cohort-repository';
import type { MemberRepository } from '../../domain/member-repository';
import type { Action } from '../../domain/policy';
import type { Viewer } from '../../domain/viewer';
import type { AuthGateway } from '../ports/auth-gateway';
import type { Clock } from '../ports/clock';
import type { FileStorage } from '../ports/file-storage';
import type { IdGenerator } from '../ports/id-generator';
import type { Mailer } from '../ports/mailer';
import type { UnitOfWork } from '../ports/unit-of-work';

/** 유스케이스가 쓰는 설정 값. API의 container가 환경변수에서 읽어 넘긴다. */
export interface UseCaseConfig {
  /** 서비스 주소. 예: 'https://app.example.test'. 승인 메일의 링크에 쓴다. */
  readonly appOrigin: string;
}

/** 모든 유스케이스가 받을 수 있는 저장소·포트·설정. 유스케이스마다 필요한 필드만 Pick으로 받는다. */
export interface UseCaseDependencies {
  readonly members: MemberRepository;
  readonly cohorts: CohortRepository;
  readonly auth: AuthGateway;
  readonly storage: FileStorage;
  readonly mailer: Mailer;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly unitOfWork: UnitOfWork;
  readonly config: UseCaseConfig;
}

export interface UseCase<Input, Output> {
  /** API가 allowedRoles(action)으로 라우트의 허용 역할을 선언한다. */
  readonly action: Action;
  /** 첫 단계에서 authorize(viewer, action)를 호출한다. 거부되면 저장소·포트를 호출하지 않는다. */
  execute(viewer: Viewer, input: Input): Promise<Output>;
}
