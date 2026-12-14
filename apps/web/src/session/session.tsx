import type { MeResponse } from '@gmep-hej/contracts';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ApiError } from '../api/client';
import { getMe } from '../api/me';

export const ANONYMOUS: MeResponse = Object.freeze({ role: 'anon' });

/**
 * loading: 첫 조회 중 / ready: 조회 성공 / error: 첫 조회 또는 다시 조회가 실패
 * 실패하면 me는 마지막으로 성공한 값(없으면 비로그인)을 유지한다.
 */
export type SessionState = 'loading' | 'ready' | 'error';

export type Session = {
  state: SessionState;
  me: MeResponse;
  error: ApiError | Error | null;
  /** /api/me를 다시 조회한다. 로그인·로그아웃·가입 뒤에 호출한다. 실패해도 예외를 던지지 않는다. */
  refresh: () => Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

export type SessionProviderProps = {
  children: ReactNode;
  /** 테스트에서 조회 함수를 바꿀 때 쓴다. */
  fetchMe?: (signal?: AbortSignal) => Promise<MeResponse>;
};

export function SessionProvider({ children, fetchMe = getMe }: SessionProviderProps) {
  const [state, setState] = useState<SessionState>('loading');
  const [me, setMe] = useState<MeResponse>(ANONYMOUS);
  const [error, setError] = useState<Session['error']>(null);
  // 늦게 도착한 이전 조회 결과가 새 조회 결과를 덮어쓰지 않게 한다.
  const latest = useRef<AbortController | null>(null);

  const load = useCallback((): Promise<void> => {
    latest.current?.abort();
    const controller = new AbortController();
    latest.current = controller;
    return fetchMe(controller.signal).then(
      (next) => {
        if (controller.signal.aborted) return;
        setMe(next);
        setError(null);
        setState('ready');
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause : new Error(String(cause)));
        setState('error');
      },
    );
  }, [fetchMe]);

  useEffect(() => {
    void load();
    return () => latest.current?.abort();
  }, [load]);

  const value = useMemo<Session>(() => ({ state, me, error, refresh: load }), [state, me, error, load]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession은 SessionProvider 안에서만 사용할 수 있습니다.');
  return session;
}

/** 승인 동문 전용 화면(명부·사진·회비)을 볼 수 있는 역할인지. 화면 표시용이며 권한 판정은 API가 한다. */
export function isMemberRole(me: MeResponse): boolean {
  return me.role === 'approved' || me.role === 'admin';
}

export function isAdmin(me: MeResponse): boolean {
  return me.role === 'admin';
}
