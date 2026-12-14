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

/**
 * 500의 내부 메시지는 응답에 넣지 않고 로그에만 기록한다.
 * 로그에는 요청 헤더·쿠키·본문·쿼리를 넣지 않는다(비밀번호, 세션 값, 연락처, 재설정 토큰이 들어 있을 수 있다).
 */
export function createErrorHandler(logger: AppLogger = consoleLogger): ErrorHandler {
  return (error, c) => {
    if (isDomainError(error)) return errorResponse(c, error);
    logger.error({
      event: 'unhandled_error',
      method: c.req.method,
      path: c.req.path,
      name: error.name,
      message: error.message,
      stack: error.stack,
    });
    const body: ErrorBody = { code: 'internal', message: internalErrorMessage };
    return c.json(body, 500);
  };
}

export const notFoundHandler: NotFoundHandler = (c) => errorResponse(c, new NotFound('요청한 주소를 찾을 수 없습니다.'));
