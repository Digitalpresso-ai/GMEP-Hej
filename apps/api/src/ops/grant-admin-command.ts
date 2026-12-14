import { isDomainError } from '@gmep-hej/core';
import { grantFirstAdmin, type GrantFirstAdminDeps } from './grant-first-admin';

/** admin:grant 계열 명령의 사용법 검사. 이메일 하나만 받는다. 맞지 않으면 null */
export function readEmailArgument(argv: readonly string[], command: string): string | null {
  const [email, ...rest] = argv;
  if (!email || rest.length > 0) {
    console.error(`사용법: ${command} <가입한 이메일>`);
    return null;
  }
  return email;
}

/**
 * 첫 관리자 지정을 실행하고 결과를 출력한다. 종료 코드를 돌려준다.
 * describeFailure는 DB 오류를 설명하는 문구를 만든다. 생략하면 오류 종류만 출력한다.
 */
export async function runGrantFirstAdmin(
  deps: GrantFirstAdminDeps,
  email: string,
  // DB 오류 메시지에는 쿼리 값이 들어갈 수 있어 기본은 오류 종류만 출력한다.
  describeFailure: (error: unknown) => string = (error) =>
    `DB 작업에 실패했습니다 (${error instanceof Error ? error.name : 'unknown'}).`,
): Promise<number> {
  try {
    const result = await grantFirstAdmin(deps, email);
    const changes = [result.approved && '승인', result.granted && '관리자 지정'].filter(Boolean);
    console.log(
      changes.length > 0
        ? `${changes.join(', ')}을(를) 마쳤습니다. 회원 ID: ${result.memberId}`
        : `이미 승인된 관리자입니다. 바꾼 것이 없습니다. 회원 ID: ${result.memberId}`,
    );
    return 0;
  } catch (error) {
    if (isDomainError(error)) {
      console.error(error.message);
      return 1;
    }
    console.error(describeFailure(error));
    return 1;
  }
}
