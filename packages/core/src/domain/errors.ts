// API 미들웨어가 code로 HTTP 상태를 정한다(401·403·404·422·409). 그 밖의 오류는 500이다.
export type DomainErrorCode = 'unauthenticated' | 'forbidden' | 'not_found' | 'validation' | 'conflict';

export abstract class DomainError extends Error {
  abstract readonly code: DomainErrorCode;
}

export class Unauthenticated extends DomainError {
  readonly code = 'unauthenticated';
  override readonly name = 'Unauthenticated';

  constructor(message = '로그인이 필요합니다.') {
    super(message);
  }
}

export class Forbidden extends DomainError {
  readonly code = 'forbidden';
  override readonly name = 'Forbidden';

  constructor(message = '권한이 없습니다.') {
    super(message);
  }
}

export class NotFound extends DomainError {
  readonly code = 'not_found';
  override readonly name = 'NotFound';

  constructor(message = '대상을 찾을 수 없습니다.') {
    super(message);
  }
}

export interface ValidationIssue {
  /** 입력 칸 이름. 예: 'email', 'cohortId' */
  readonly path: string;
  readonly message: string;
}

export class Validation extends DomainError {
  readonly code = 'validation';
  override readonly name = 'Validation';

  constructor(
    message = '입력 값을 확인해 주세요.',
    readonly issues: readonly ValidationIssue[] = [],
  ) {
    super(message);
  }
}

export class Conflict extends DomainError {
  readonly code = 'conflict';
  override readonly name = 'Conflict';

  constructor(message = '현재 상태에서는 처리할 수 없습니다.') {
    super(message);
  }
}

export function isDomainError(error: unknown): error is DomainError {
  return error instanceof DomainError;
}
