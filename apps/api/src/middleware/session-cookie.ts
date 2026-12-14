import type { AuthSession } from '@gmep-hej/core';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppConfig } from '../deps';

// AuthSession(문자열 값의 레코드)을 JSON → base64url로 바꿔 쿠키 하나에 저장한다.
// 브라우저는 4096바이트를 넘는 쿠키를 저장하지 않고 오류도 알리지 않으므로, 넘으면 저장 전에 오류를 발생시킨다.

const baseName = 'hej_session';
const maxCookieValueLength = 3800;
const maxEntries = 16;

/** Secure일 때는 __Host- 접두어를 붙여 하위 도메인이나 http 응답이 같은 이름의 쿠키를 덮어쓰지 못하게 한다. */
export function sessionCookieName(config: Pick<AppConfig, 'cookieSecure'>): string {
  return config.cookieSecure ? `__Host-${baseName}` : baseName;
}

export function encodeSession(session: AuthSession): string {
  return Buffer.from(JSON.stringify(session), 'utf8').toString('base64url');
}

/** 형식이 틀리면 null. 값은 해석하지 않고 모양(문자열 값의 객체)만 확인한다. */
export function decodeSession(value: string): AuthSession | null {
  if (value === '' || value.length > maxCookieValueLength || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  const entries = Object.entries(parsed);
  if (entries.length === 0 || entries.length > maxEntries) return null;
  if (!entries.every(([, v]) => typeof v === 'string')) return null;
  return Object.freeze(Object.fromEntries(entries) as Record<string, string>);
}

export type SessionCookie =
  | { readonly kind: 'none' }
  | { readonly kind: 'malformed' }
  | { readonly kind: 'present'; readonly session: AuthSession };

export function readSessionCookie(c: Context, config: AppConfig): SessionCookie {
  const value = getCookie(c, sessionCookieName(config));
  if (value === undefined) return { kind: 'none' };
  const session = decodeSession(value);
  return session === null ? { kind: 'malformed' } : { kind: 'present', session };
}

function cookieOptions(config: AppConfig) {
  return { httpOnly: true, secure: config.cookieSecure, sameSite: 'Lax', path: '/' } as const;
}

export function writeSessionCookie(c: Context, config: AppConfig, session: AuthSession): void {
  const value = encodeSession(session);
  if (value.length > maxCookieValueLength) {
    throw new Error(`세션 쿠키 값이 ${maxCookieValueLength}자를 넘어 브라우저에 저장되지 않습니다.`);
  }
  setCookie(c, sessionCookieName(config), value, { ...cookieOptions(config), maxAge: config.sessionMaxAgeSeconds });
}

export function clearSessionCookie(c: Context, config: AppConfig): void {
  deleteCookie(c, sessionCookieName(config), cookieOptions(config));
}
