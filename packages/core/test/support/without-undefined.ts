/** 값이 undefined인 속성을 뺀 얕은 복사. 인메모리 구현이 DB 구현처럼 "값 없음은 속성 없음"으로 돌려주게 한다. */
export function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}
