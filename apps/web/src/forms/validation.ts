import { ApiError, FALLBACK_MESSAGE } from '../api/client';

/** 입력 칸 이름 → 오류 문구 */
export type FieldErrors = Readonly<Record<string, string>>;

type Issue = { readonly path: readonly PropertyKey[]; readonly message: string };

/** contracts의 Zod 스키마가 가진 safeParse만 요구한다. web은 zod를 직접 의존하지 않는다. */
export type InputSchema<T> = {
  safeParse(data: unknown): { success: true; data: T } | { success: false; error: { issues: readonly Issue[] } };
};

export type Validated<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

/**
 * 서버와 같은 contracts 스키마로 입력을 검사한다. 실패하면 칸마다 첫 번째 오류 문구를 돌려주므로
 * 화면에 보이는 문구가 API의 fields 문구와 같다.
 */
export function validate<T>(schema: InputSchema<T>, values: unknown): Validated<T> {
  const result = schema.safeParse(values);
  if (result.success) return { ok: true, data: result.data };
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : 'form';
    if (!(key in errors)) errors[key] = issue.message;
  }
  return { ok: false, errors };
}

export type SubmitFailure = { fields: FieldErrors; message: string | null };

/**
 * 요청 실패를 화면 표시용으로 나눈다. 검증 오류(422)의 fields는 입력 칸 아래에,
 * 그 밖의 문구는 폼 아래 오류 줄에 보여 준다.
 */
export function failureOf(error: unknown): SubmitFailure {
  if (error instanceof ApiError) {
    if (error.code === 'validation' && error.fields && Object.keys(error.fields).length > 0) {
      return { fields: error.fields, message: null };
    }
    return { fields: {}, message: error.message || FALLBACK_MESSAGE };
  }
  return { fields: {}, message: FALLBACK_MESSAGE };
}

/** 취소된 요청(화면을 떠남)인지. 이때는 오류를 표시하지 않는다. */
export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}
