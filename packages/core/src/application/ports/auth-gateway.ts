/**
 * 인증 공급자가 발급한 세션. API는 내용을 해석하지 않고 그대로 보관했다가 돌려준다(예: 키마다 쿠키 하나).
 */
export type AuthSession = Readonly<Record<string, string>>;

export interface Credentials {
  readonly email: string;
  readonly password: string;
}

export interface SignedIn {
  readonly accountId: string;
  readonly session: AuthSession;
}

export interface AuthGateway {
  /** 이미 가입한 이메일이면 Conflict, 공급자가 비밀번호를 거부하면 Validation. */
  signUp(credentials: Credentials): Promise<{ accountId: string }>;
  /** 이메일이나 비밀번호가 틀리면 Unauthenticated. 어느 쪽이 틀렸는지 구분하지 않는다. */
  signIn(credentials: Credentials): Promise<SignedIn>;
  /** 이미 만료된 세션이어도 성공한다. */
  signOut(session: AuthSession): Promise<void>;
  /**
   * 유효하지 않으면 null. 공급자가 세션을 갱신하면 새 session을 돌려주고, API는 보관한 값을 바꾼다.
   */
  verifySession(session: AuthSession): Promise<SignedIn | null>;
  /** 가입하지 않은 이메일이어도 성공한다. 가입 여부를 알려주지 않는다. */
  requestPasswordReset(email: string): Promise<void>;
  /** 재설정 메일 링크의 토큰으로 비밀번호를 바꾼다. 토큰이 틀리거나 만료되면 Unauthenticated. */
  resetPassword(input: { token: string; newPassword: string }): Promise<void>;
  /**
   * 이 세션의 계정 비밀번호를 바꾼다. 이 세션은 유지하고 같은 계정의 다른 세션은 끝낸다.
   * 공급자가 비밀번호를 거부하면 Validation, 세션이 무효면 Unauthenticated.
   */
  changePassword(session: AuthSession, newPassword: string): Promise<void>;
  /** 계정이 없어도 성공한다. 중간에 실패한 탈퇴를 다시 실행할 수 있게 한다. */
  deleteAccount(accountId: string): Promise<void>;
}
