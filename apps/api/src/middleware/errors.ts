import type { ErrorBody } from '@gmep-hej/contracts';
import { NotFound, Validation, isDomainError, type DomainError, type DomainErrorCode } from '@gmep-hej/core';
import type { Context, ErrorHandler, NotFoundHandler } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { AppLogger } from '../deps';

const statusByCode = {
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  validation: 422,
  conflict: 409,
} as const satisfies Record<DomainErrorCode, ContentfulStatusCode>;

export const internalErrorMessage = '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.';

export function domainErrorStatus(error: DomainError): ContentfulStatusCode {
  return statusByCode[error.code];
}

export function domainErrorBody(error: DomainError): ErrorBody {
  const body: ErrorBody = { code: error.code, message: error.message };
  if (error instanceof Validation && error.issues.length > 0) {
    // 같은 칸의 오류가 여럿이면 첫 문구만 보여준다.
    const fields: Record<string, string> = {};
    for (const issue of error.issues) fields[issue.path] ??= issue.message;
    body.fields = fields;
  }
  return body;
}

export function errorResponse(c: Context, error: DomainError): Response {
  return c.json(domainErrorBody(error), domainErrorStatus(error));
}

export const consoleLogger: AppLogger = {
  error: (entry) => console.error(JSON.stringify(entry)),
};

const maxCauseDepth = 3;

/** DB 드라이버(postgres.js, PGlite)의 오류. SQLSTATE 코드와 심각도 또는 발생 함수 이름을 가진다. */
function isDatabaseError(error: object): boolean {
  const candidate = error as { code?: unknown; severity?: unknown; routine?: unknown };
  return (
    typeof candidate.code === 'string' &&
    /^[0-9A-Z]{5}$/.test(candidate.code) &&
    (typeof candidate.severity === 'string' || typeof candidate.routine === 'string')
  );
}

/** stack의 첫 부분(오류 메시지)을 빼고 호출 위치 줄만 남긴다. */
function stackFrames(stack: string | undefined): string | undefined {
  const start = stack?.indexOf('\n    at ') ?? -1;
  return start < 0 ? undefined : stack!.slice(start + 1);
}

/**
 * 오류를 로그에 남길 필드로 바꾼다. 값이 들어갈 수 있는 부분은 뺀다.
 * - Drizzle 쿼리 오류(query, params 속성): 메시지에 쿼리 값(이메일, 연락처 등)이 그대로 들어가므로 SQL 문장만 남긴다.
 * - DB 드라이버 오류: message와 detail에 행 값이 들어갈 수 있으므로 SQLSTATE 코드와 제약·테이블·열 이름만 남긴다.
 * - 그 밖의 오류: 이름과 메시지. stack은 메시지 줄을 빼고 호출 위치만 남긴다.
 */
export function describeError(error: unknown, depth = 0): Record<string, unknown> {
  if (typeof error !== 'object' || error === null) return { name: typeof error };
  const fields: Record<string, unknown> = { name: error instanceof Error ? error.name : 'object' };
  const { query, params } = error as { query?: unknown; params?: unknown };
  if (typeof query === 'string' && Array.isArray(params)) {
    fields.query = query;
  } else if (isDatabaseError(error)) {
    const db = error as Record<string, unknown>;
    for (const key of ['code', 'constraint_name', 'constraint', 'table_name', 'table', 'column_name', 'column', 'routine']) {
      if (typeof db[key] === 'string') fields[key] = db[key];
    }
  } else if (error instanceof Error) {
    fields.message = error.message;
  }
  if (error instanceof Error) {
    const frames = stackFrames(error.stack);
    if (frames !== undefined) fields.stack = frames;
    if (error.cause !== undefined && depth < maxCauseDepth) fields.cause = describeError(error.cause, depth + 1);
  }
  return fields;
}

/**
 * 500의 내부 메시지는 응답에 넣지 않고 로그에만 기록한다.
 * 로그에는 요청 헤더·쿠키·본문·쿼리를 넣지 않는다(비밀번호, 세션 값, 연락처, 재설정 토큰이 들어 있을 수 있다).
 * 오류 객체도 describeError로 값이 들어갈 수 있는 부분을 뺀다.
 */
export function createErrorHandler(logger: AppLogger = consoleLogger): ErrorHandler {
  return (error, c) => {
    if (isDomainError(error)) return errorResponse(c, error);
    logger.error({
      event: 'unhandled_error',
      method: c.req.method,
      path: c.req.path,
      ...describeError(error),
    });
    const body: ErrorBody = { code: 'internal', message: internalErrorMessage };
    return c.json(body, 500);
  };
}

export const notFoundHandler: NotFoundHandler = (c) => errorResponse(c, new NotFound('요청한 주소를 찾을 수 없습니다.'));
