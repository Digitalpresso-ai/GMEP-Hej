import {
  loginResponseSchema,
  signupResponseSchema,
  type ChangePasswordRequest,
  type LoginRequest,
  type LoginResponse,
  type PasswordResetMailRequest,
  type PasswordResetRequest,
  type SignupRequest,
  type SignupResponse,
  type WithdrawRequest,
} from '@gmep-hej/contracts';
import { apiRequest, apiSend } from './client';

/** 가입 신청. 성공하면 서버가 세션 쿠키를 설정하므로 useSession().refresh()로 상태를 다시 조회한다. */
export function signup(body: SignupRequest): Promise<SignupResponse> {
  return apiRequest('/api/auth/signup', signupResponseSchema, { method: 'POST', body });
}

/** 로그인. 성공하면 세션 쿠키가 설정된다. 이메일·비밀번호가 맞지 않으면 code 'unauthenticated'. */
export function login(body: LoginRequest): Promise<LoginResponse> {
  return apiRequest('/api/auth/login', loginResponseSchema, { method: 'POST', body });
}

/** 세션 쿠키를 지운다. 성공 후 useSession().refresh()로 상태를 다시 조회한다. */
export function logout(): Promise<void> {
  return apiSend('/api/auth/logout', { method: 'POST' });
}

/** 비밀번호 재설정 메일을 요청한다. 가입하지 않은 주소여도 서버는 같은 응답(204)을 준다. */
export function requestPasswordResetMail(body: PasswordResetMailRequest): Promise<void> {
  return apiSend('/api/auth/password-reset/mail', { method: 'POST', body });
}

/** 재설정 메일 링크의 토큰으로 새 비밀번호를 정한다. */
export function resetPassword(body: PasswordResetRequest): Promise<void> {
  return apiSend('/api/auth/password-reset', { method: 'POST', body });
}

/** 로그인한 회원이 현재 비밀번호를 확인하고 새 비밀번호로 바꾼다. */
export function changePassword(body: ChangePasswordRequest): Promise<void> {
  return apiSend('/api/auth/password', { method: 'POST', body });
}

/**
 * 현재 비밀번호를 확인하고 탈퇴한다. 성공하면 서버가 세션 쿠키를 지우므로 useSession().refresh()로 상태를 다시 조회한다.
 * 비밀번호가 틀리면 code 'validation'(currentPassword 칸), 마지막 관리자면 code 'conflict'.
 */
export function withdraw(body: WithdrawRequest): Promise<void> {
  return apiSend('/api/me/withdraw', { method: 'POST', body });
}
