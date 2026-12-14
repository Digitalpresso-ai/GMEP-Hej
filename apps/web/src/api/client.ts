import { errorBodySchema, type ErrorCode } from '@gmep-hej/contracts';

/** 시안의 저장 실패 문구. 서버 내부 오류, 형식에 맞지 않는 응답, 네트워크 실패에 쓴다. */
export const FALLBACK_MESSAGE = '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.';

/** network: 요청이 서버에 닿지 못했다(HTTP 상태 0). */
export type ApiErrorCode = ErrorCode | 'network';

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  /** HTTP 상태. 네트워크 실패는 0 */
  readonly status: number;
  /** 검증 오류(422)일 때 필드 이름 → 오류 문구 */
  readonly fields: Readonly<Record<string, string>> | undefined;

  constructor(code: ApiErrorCode, message: string, status: number, fields?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

/**
 * contracts의 Zod 스키마가 가진 safeParse만 요구한다.
 * web은 zod를 직접 의존하지 않으므로 구조 타입으로 받는다.
 */
export type ResponseSchema<T> = {
  safeParse(data: unknown): { success: true; data: T } | { success: false };
};

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** JSON으로 보낼 본문 */
  body?: unknown;
  signal?: AbortSignal;
};

async function send(path: string, { method = 'GET', body, signal }: RequestOptions): Promise<Response> {
  if (!path.startsWith('/api/')) throw new Error(`API 경로는 /api/로 시작해야 합니다: ${path}`);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      // 세션은 같은 출처의 httpOnly 쿠키로 전달한다.
      credentials: 'same-origin',
      signal,
    });
  } catch (cause) {
    // 호출한 쪽이 취소한 요청은 오류 문구로 바꾸지 않고 그대로 전달한다.
    if (signal?.aborted) throw cause;
    throw new ApiError('network', FALLBACK_MESSAGE, 0);
  }
  if (!response.ok) throw await toApiError(response);
  return response;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const parsed = errorBodySchema.safeParse(await readJson(response));
  if (!parsed.success) return new ApiError('internal', FALLBACK_MESSAGE, response.status);
  const { code, message, fields } = parsed.data;
  // 500 응답 문구는 사용자에게 보여 줄 내용이 아니므로 시안 문구로 바꾼다.
  const shown = code === 'internal' ? FALLBACK_MESSAGE : message;
  return new ApiError(code, shown, response.status, fields);
}

/**
 * 같은 출처의 `/api/...`를 호출하고 응답 본문을 schema로 parse해 돌려준다.
 * 실패하면 ApiError를 던진다.
 */
export async function apiRequest<T>(path: string, schema: ResponseSchema<T>, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options);
  const parsed = schema.safeParse(await readJson(response));
  if (!parsed.success) throw new ApiError('internal', FALLBACK_MESSAGE, response.status);
  return parsed.data;
}

/** 응답 본문을 쓰지 않는 요청(로그아웃 등). 실패하면 ApiError를 던진다. */
export async function apiSend(path: string, options: RequestOptions = {}): Promise<void> {
  await send(path, options);
}

export type DownloadedFile = {
  blob: Blob;
  /** Content-Disposition의 filename 값. 없으면 null */
  fileName: string | null;
};

/** 파일 응답(CSV 등)을 받는다. 실패 응답은 JSON 오류 본문이라 다른 요청과 같은 ApiError가 된다. */
export async function apiDownload(path: string, options: Pick<RequestOptions, 'signal'> = {}): Promise<DownloadedFile> {
  const response = await send(path, options);
  const match = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '');
  return { blob: await response.blob(), fileName: match?.[1] ?? null };
}
