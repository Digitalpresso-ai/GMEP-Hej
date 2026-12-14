// core는 값 없음을 undefined(속성 없음)로, contracts 응답은 null로 나타낸다.

export function orNull<T>(value: T | undefined): T | null {
  return value === undefined ? null : value;
}

export type WithNulls<T, K extends keyof T> = { [P in K]-?: Exclude<T[P], undefined> | null };

/** source에서 keys만 골라 값이 없으면 null을 넣는다. 예: withNulls(member, ['company', 'title']) */
export function withNulls<T extends object, const K extends keyof T>(source: T, keys: readonly K[]): WithNulls<T, K> {
  const result = {} as WithNulls<T, K>;
  for (const key of keys) {
    result[key] = orNull(source[key]) as WithNulls<T, K>[K];
  }
  return result;
}

/** Date를 contracts의 ISO 문자열로 바꾼다. null은 그대로 둔다. */
export function isoOrNull(value: Date | null | undefined): string | null {
  return value == null ? null : value.toISOString();
}
