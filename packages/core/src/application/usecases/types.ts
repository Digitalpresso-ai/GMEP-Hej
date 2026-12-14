import type { Action } from '../../domain/policy';
import type { Viewer } from '../../domain/viewer';
import type { AuthGateway } from '../ports/auth-gateway';
import type { Clock } from '../ports/clock';
import type { FileStorage } from '../ports/file-storage';
import type { IdGenerator } from '../ports/id-generator';
import type { Mailer } from '../ports/mailer';
import type { TransactionRepositories, UnitOfWork } from '../ports/unit-of-work';

/** 유스케이스가 쓰는 설정 값. API의 container가 환경변수에서 읽어 넘긴다. */
export interface UseCaseConfig {
  /** 서비스 주소. 예: 'https://app.example.test'. 승인 메일의 링크에 쓴다. */
  readonly appOrigin: string;
}

/**
 * 모든 유스케이스가 받을 수 있는 저장소·포트·설정. 유스케이스마다 필요한 필드만 Pick으로 받는다.
 * 저장소는 TransactionRepositories의 필드(members, cohorts, news, coups, coupInterests, photos, bylaws, dues)다.
 */
export interface UseCaseDependencies extends TransactionRepositories {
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

/** 유스케이스 목록의 항목. 목록에 등록하면 역할 표 테스트가 자동으로 포함한다. */
export interface UseCaseEntry {
  readonly name: string;
  readonly action: Action;
  readonly create: (deps: UseCaseDependencies) => UseCase<never, unknown>;
}
