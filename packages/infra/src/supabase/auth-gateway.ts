import {
  Conflict,
  duplicateEmailMessage,
  invalidCredentialsMessage,
  Unauthenticated,
  Validation,
  type AuthGateway,
  type AuthSession,
  type Credentials,
  type SignedIn,
} from '@gmep-hej/core';
import {
  isAuthApiError,
  isAuthError,
  isAuthSessionMissingError,
  isAuthWeakPasswordError,
  type Session,
  type SupabaseClient,
} from '@supabase/supabase-js';
import { createServerClient, type SupabaseConnectionConfig } from './client';

export interface SupabaseAuthGatewayConfig extends SupabaseConnectionConfig {
  /** 서비스 주소. 비밀번호 재설정 메일의 링크가 `${appOrigin}/reset-password`로 돌아온다. */
  readonly appOrigin: string;
}

/** 쿠키에 보관하는 세션의 모양. AuthSession은 문자열 값의 레코드라 이 두 키만 담는다. */
export interface SupabaseSession extends AuthSession {
  readonly access_token: string;
  readonly refresh_token: string;
}

export const resetPasswordPath = '/reset-password';

/** 만료까지 이 시간보다 적게 남은 access token은 확인하기 전에 갱신한다. */
const refreshMarginMs = 30_000;

export const invalidResetTokenMessage = '재설정 링크가 만료되었거나 올바르지 않습니다. 재설정 메일을 다시 요청해 주세요.';
export const weakPasswordMessage = '비밀번호가 너무 짧거나 쉽습니다. 다른 비밀번호를 입력해 주세요.';
export const samePasswordMessage = '지금 쓰는 비밀번호와 다른 비밀번호를 입력해 주세요.';

/**
 * Supabase Auth로 AuthGateway를 구현한다. 서버에서만 쓴다.
 *
 * - 관리자 호출(계정 생성·삭제, 비밀번호 변경)은 secret key 클라이언트로 한다.
 * - 사용자 세션 호출은 publishable key 클라이언트로 하고, 호출마다 새 클라이언트를 만든다.
 *   supabase-js 클라이언트는 마지막 세션과 진행 중인 갱신을 인스턴스에 보관하므로, 요청 사이에 공유하면
 *   다른 사용자의 갱신 결과를 받을 수 있다.
 * - 공급자가 세션이나 자격 증명을 거부한 경우(4xx)와 공급자에 닿지 못한 경우(네트워크 오류, 5xx, 429)를 나눈다.
 *   거부는 포트 계약의 결과(Unauthenticated, null, 성공)로 바꾸고, 닿지 못한 경우는 오류를 그대로 발생시켜 500이 되게 한다.
 */
export class SupabaseAuthGateway implements AuthGateway {
  private readonly admin: SupabaseClient;

  constructor(private readonly config: SupabaseAuthGatewayConfig) {
    // 관리자 API 호출은 세션을 쓰지 않으므로 인스턴스 하나를 공유한다.
    this.admin = createServerClient(config, config.secretKey);
  }

  /**
   * 가입 메일 인증을 끄는 설계라 이메일을 인증된 상태로 만든다.
   * 세션은 만들지 않는다. 가입 유스케이스가 회원 행을 저장한 뒤 signIn으로 세션을 받는다.
   */
  async signUp(credentials: Credentials): Promise<{ accountId: string }> {
    const { data, error } = await this.admin.auth.admin.createUser({
      email: credentials.email,
      password: credentials.password,
      email_confirm: true,
    });
    if (error) {
      if (isDuplicateEmail(error)) throw new Conflict(duplicateEmailMessage);
      if (error.code === 'email_address_invalid') {
        throw new Validation(undefined, [{ path: 'email', message: '이메일 주소를 확인해 주세요.' }]);
      }
      throw passwordError(error, 'password');
    }
    return { accountId: data.user.id };
  }

  async signIn(credentials: Credentials): Promise<SignedIn> {
    const { data, error } = await this.userClient().auth.signInWithPassword(credentials);
    if (error) {
      if (isRejection(error)) throw new Unauthenticated(invalidCredentialsMessage);
      throw error;
    }
    return { accountId: data.user.id, session: toAuthSession(data.session) };
  }

  /**
   * 이 세션만 끝낸다(scope: 'local'). 같은 계정의 다른 기기 세션은 유지한다.
   * access token이 만료됐으면 갱신한 세션을 끝낸다. 갱신도 거부되면 이미 끝난 세션이므로 성공으로 처리한다.
   */
  async signOut(session: AuthSession): Promise<void> {
    const { access_token: accessToken, refresh_token: refreshToken } = session;
    if (accessToken && !isExpiring(accessToken) && (await this.endSession(accessToken))) return;
    if (!refreshToken) return;
    const refreshed = await this.refresh(refreshToken);
    if (refreshed) await this.endSession(refreshed.access_token);
  }

  /**
   * access token을 Auth 서버에 확인한다. 만료됐거나(만료 직전 포함) 거부되면 refresh token으로 갱신하고
   * 갱신한 세션을 돌려준다. API의 viewer 미들웨어가 바뀐 세션을 쿠키에 다시 쓴다.
   * 세션이 바뀌지 않았으면 받은 session 객체를 그대로 돌려준다.
   */
  async verifySession(session: AuthSession): Promise<SignedIn | null> {
    const { access_token: accessToken, refresh_token: refreshToken } = session;
    if (!accessToken || !refreshToken) return null;

    if (!isExpiring(accessToken)) {
      const accountId = await this.userIdOf(accessToken);
      if (accountId !== null) return { accountId, session };
    }
    const refreshed = await this.refresh(refreshToken);
    if (refreshed === null) return null;
    return { accountId: refreshed.user.id, session: toAuthSession(refreshed) };
  }

  /**
   * 가입 여부를 드러내지 않도록 거부 응답(4xx)은 성공으로 처리한다.
   * Supabase는 가입한 이메일에만 발송 간격 제한(429)을 적용하므로 429도 성공으로 처리한다.
   *
   * 링크 형식: Supabase의 비밀번호 재설정(Reset Password) 메일 템플릿이
   * `{{ .RedirectTo }}?token_hash={{ .TokenHash }}`로 연결해야 한다. RedirectTo는 아래 redirectTo 값이며,
   * Auth의 Redirect URLs 목록에 없으면 Site URL로 바뀌어 재설정 화면으로 돌아오지 못한다.
   * web의 재설정 화면이 쿼리 문자열의 token_hash를 읽어 resetPassword의 token으로 보낸다.
   * 로컬 스택은 supabase/config.toml과 supabase/templates/recovery.html, 클라우드 프로젝트는 Auth 설정에서 지정한다.
   */
  async requestPasswordReset(email: string): Promise<void> {
    const { error } = await this.userClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${this.config.appOrigin}${resetPasswordPath}`,
    });
    if (error && !(isAuthApiError(error) && error.status >= 400 && error.status < 500)) throw error;
  }

  /**
   * token은 재설정 메일 링크의 token_hash다. 토큰으로 복구 세션을 받은 뒤 그 세션으로 비밀번호를 바꾸고,
   * 복구 세션은 끝낸다. 토큰은 한 번만 쓸 수 있어 비밀번호가 거부되면 메일을 다시 요청해야 한다.
   */
  async resetPassword(input: { token: string; newPassword: string }): Promise<void> {
    if (input.token === '') throw new Unauthenticated(invalidResetTokenMessage);
    const client = this.userClient();
    const { data, error } = await client.auth.verifyOtp({ type: 'recovery', token_hash: input.token });
    if (error) {
      if (isRejection(error)) throw new Unauthenticated(invalidResetTokenMessage);
      throw error;
    }
    if (data.session === null) throw new Unauthenticated(invalidResetTokenMessage);

    try {
      const { error: updateError } = await client.auth.updateUser({ password: input.newPassword });
      if (updateError) throw passwordError(updateError, 'newPassword');
    } finally {
      await this.endSession(data.session.access_token).catch(() => false);
    }
  }

  /**
   * 사용자 세션으로 비밀번호를 바꾼다. Supabase Auth는 이 경우 요청한 세션만 남기고 같은 계정의 다른 세션을 끝낸다.
   * 관리자 API(updateUserById)로 바꾸면 요청한 세션까지 모두 끝나 바꾼 직후 로그아웃된다.
   * viewer 미들웨어가 만료 직전 토큰을 이미 갱신했으므로 setSession은 토큰을 다시 갱신하지 않고 쿠키 값이 그대로 유효하다.
   */
  async changePassword(session: AuthSession, newPassword: string): Promise<void> {
    const { access_token: accessToken, refresh_token: refreshToken } = session;
    if (!accessToken || !refreshToken) throw new Unauthenticated();
    const client = this.userClient();
    const { error: sessionError } = await client.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    if (sessionError) {
      if (isRejection(sessionError)) throw new Unauthenticated();
      throw sessionError;
    }
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) {
      const mapped = passwordError(error, 'newPassword');
      if (mapped === error && isRejection(error)) throw new Unauthenticated();
      throw mapped;
    }
  }

  async deleteAccount(accountId: string): Promise<void> {
    // Supabase 계정 ID는 UUID다. 다른 형식은 있을 수 없는 계정이므로 이미 없는 것으로 본다.
    if (!isAccountId(accountId)) return;
    const { error } = await this.admin.auth.admin.deleteUser(accountId);
    if (error && !isUserNotFound(error)) throw error;
  }

  private userClient(): SupabaseClient {
    return createServerClient(this.config, this.config.publishableKey);
  }

  /** 계정 ID. 토큰이 거부되면 null. */
  private async userIdOf(accessToken: string): Promise<string | null> {
    const { data, error } = await this.userClient().auth.getUser(accessToken);
    if (error) {
      if (isRejection(error)) return null;
      throw error;
    }
    return data.user.id;
  }

  /** 갱신한 세션. refresh token이 거부되면 null. */
  private async refresh(refreshToken: string): Promise<Session | null> {
    const { data, error } = await this.userClient().auth.refreshSession({ refresh_token: refreshToken });
    if (error) {
      if (isRejection(error)) return null;
      throw error;
    }
    return data.session;
  }

  /** 이 access token의 세션만 끝낸다. 끝냈으면 true, 토큰이 거부되면 false. */
  private async endSession(accessToken: string): Promise<boolean> {
    // 로그아웃 엔드포인트는 사용자 토큰만으로 동작한다. 관리자 API 이름이지만 secret key를 쓰지 않는다.
    const { error } = await this.userClient().auth.admin.signOut(accessToken, 'local');
    if (!error) return true;
    if (isRejection(error)) return false;
    throw error;
  }
}

export function createSupabaseAuthGateway(config: SupabaseAuthGatewayConfig): SupabaseAuthGateway {
  return new SupabaseAuthGateway(config);
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** supabase-js 관리자 API는 UUID가 아닌 ID를 받으면 요청 전에 오류를 발생시킨다. */
function isAccountId(value: string): boolean {
  return uuidPattern.test(value);
}

function toAuthSession(session: Session): SupabaseSession {
  return { access_token: session.access_token, refresh_token: session.refresh_token };
}

/**
 * 공급자가 요청을 거부한 경우. 429(요청 제한)는 거부가 아니라 일시적 실패로 본다.
 * 세션이 이미 끝난 경우(session_not_found)는 supabase-js가 AuthSessionMissingError로 바꾼다.
 */
function isRejection(error: unknown): boolean {
  if (isAuthSessionMissingError(error) || isAuthWeakPasswordError(error)) return true;
  return isAuthApiError(error) && error.status >= 400 && error.status < 500 && error.status !== 429;
}

function isDuplicateEmail(error: unknown): boolean {
  if (!isAuthError(error)) return false;
  return error.code === 'email_exists' || error.code === 'user_already_exists';
}

function isUserNotFound(error: unknown): boolean {
  return isAuthApiError(error) && (error.code === 'user_not_found' || error.status === 404);
}

/** 비밀번호 거부는 Validation으로, 그 밖의 오류는 그대로 돌려준다(호출한 쪽이 발생시킨다). */
function passwordError(error: unknown, path: string): unknown {
  if (isAuthWeakPasswordError(error) || (isAuthError(error) && error.code === 'weak_password')) {
    return new Validation(undefined, [{ path, message: weakPasswordMessage }]);
  }
  if (isAuthError(error) && error.code === 'same_password') {
    return new Validation(undefined, [{ path, message: samePasswordMessage }]);
  }
  return error;
}

/**
 * JWT의 exp를 서명 확인 없이 읽어 만료(또는 만료 직전)인지 본다. 갱신을 먼저 할지 정하는 데만 쓰고,
 * 세션이 유효한지는 항상 Auth 서버가 확인한다. exp를 읽을 수 없으면 서버에 확인하도록 false.
 */
export function isExpiring(accessToken: string, now: number = Date.now()): boolean {
  const payload = accessToken.split('.')[1];
  if (!payload) return false;
  try {
    const claims: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const exp = typeof claims === 'object' && claims !== null ? (claims as { exp?: unknown }).exp : undefined;
    return typeof exp === 'number' && exp * 1000 <= now + refreshMarginMs;
  } catch {
    return false;
  }
}
