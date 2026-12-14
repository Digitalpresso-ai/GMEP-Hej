/** 조건부 클래스 이름을 공백으로 합친다. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}
