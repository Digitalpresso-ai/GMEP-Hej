import {
  changePasswordRequestSchema,
  loginRequestSchema,
  loginResponseSchema,
  passwordResetMailRequestSchema,
  passwordResetRequestSchema,
  signupRequestSchema,
  signupResponseSchema,
  type LoginResponse,
  type SignupResponse,
} from '@gmep-hej/contracts';
import {
  createChangePassword,
  createRequestPasswordReset,
  createResetPassword,
  createSignIn,
  createSignOut,
  createSignUp,
  Unauthenticated,
  type AuthSession,
} from '@gmep-hej/core';
import { readSessionCookie } from '../middleware/session-cookie';
import { noContent, type RouteModule } from './registrar';

export const logoutPublicReason =
  '만료·무효 세션 쿠키는 viewer 판정에서 비로그인이 되므로, 비로그인도 호출해 쿠키를 지울 수 있어야 한다. ' +
  '로그인 상태면 auth.signOut 유스케이스로, 아니면 쿠키의 세션으로 인증 공급자에 이 세션만 끝내도록 요청한다. 데이터를 돌려주지 않는다.';

export const authRoutes: RouteModule = (r) => {
  r.route({
    method: 'POST',
    path: '/auth/signup',
    action: 'auth.signUp',
    body: signupRequestSchema,
    response: signupResponseSchema,
    status: 201,
    handler: async ({ viewer, deps, body, session }): Promise<SignupResponse> => {
      const result = await createSignUp(deps).execute(viewer, body);
      session.set(result.session);
      return { memberId: result.memberId, status: result.status };
    },
  });

  r.route({
    method: 'POST',
    path: '/auth/login',
    action: 'auth.signIn',
    body: loginRequestSchema,
    response: loginResponseSchema,
    handler: async ({ viewer, deps, body, session }): Promise<LoginResponse> => {
      const result = await createSignIn(deps).execute(viewer, body);
      session.set(result.session);
      return result.me;
    },
  });

  r.publicRoute({
    method: 'POST',
    path: '/auth/logout',
    reason: logoutPublicReason,
    response: noContent,
    handler: async ({ viewer, deps, session, hono }) => {
      // 이 요청의 세션만 끝낸다. 확인을 통과했으면 그 세션(갱신됐으면 갱신된 값, 같은 세션이다)을,
      // 만료·무효로 판정됐으면 쿠키에 있던 값을 그대로 넘긴다. 형식이 깨진 쿠키는 넘길 세션이 없다.
      const cookie = readSessionCookie(hono, deps.config);
      const target: AuthSession | null = session.current ?? (cookie.kind === 'present' ? cookie.session : null);
      // 인증 공급자 호출이 실패해도 이 기기에서는 로그아웃되도록 먼저 쿠키를 지운다(실패는 500으로 알린다).
      session.clear();
      if (target === null) return;
      if (viewer.role === 'anon') {
        // 정책 표의 auth.signOut은 로그인 회원만 허용한다. 만료 세션은 AuthGateway 계약상 signOut이 성공한다.
        await deps.auth.signOut(target);
        return;
      }
      await createSignOut(deps).execute(viewer, { session: target });
    },
  });

  r.route({
    method: 'POST',
    path: '/auth/password-reset/mail',
    action: 'auth.requestPasswordReset',
    body: passwordResetMailRequestSchema,
    response: noContent,
    handler: async ({ viewer, deps, body }) => {
      await createRequestPasswordReset(deps).execute(viewer, body);
    },
  });

  r.route({
    method: 'POST',
    path: '/auth/password-reset',
    action: 'auth.resetPassword',
    body: passwordResetRequestSchema,
    response: noContent,
    handler: async ({ viewer, deps, body }) => {
      await createResetPassword(deps).execute(viewer, body);
    },
  });

  r.route({
    method: 'POST',
    path: '/auth/password',
    action: 'auth.changePassword',
    body: changePasswordRequestSchema,
    response: noContent,
    handler: async ({ viewer, deps, body, session }) => {
      // 허용 역할 검사를 통과했으면 viewer 미들웨어가 확인한 세션이 있다.
      if (session.current === null) throw new Unauthenticated();
      await createChangePassword(deps).execute(viewer, { ...body, session: session.current });
    },
  });
};
