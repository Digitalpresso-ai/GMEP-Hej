import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getPendingCount } from '../api/admin';
import { isAdmin, useSession } from '../session/session';

export type PendingCount = {
  /** 승인 대기 수. 관리자가 아니거나 아직 조회하지 못했으면 0 */
  count: number;
  /** 다시 조회한다. 관리 화면에서 승인·반려한 뒤 호출한다. */
  refresh: () => void;
};

const PendingCountContext = createContext<PendingCount>({ count: 0, refresh: () => {} });

export type PendingCountProviderProps = {
  children: ReactNode;
  /** 테스트에서 조회 함수를 바꿀 때 쓴다. */
  load?: (signal?: AbortSignal) => Promise<number>;
};

/**
 * 관리 메뉴 배지(시안 #pendBadge)에 쓰는 승인 대기 수를 관리자에게만 조회한다.
 * 배지는 편의 기능이라 조회가 실패해도 안내 없이 마지막 값을 유지한다.
 */
export function PendingCountProvider({ children, load = getPendingCount }: PendingCountProviderProps) {
  const { me } = useSession();
  const admin = isAdmin(me);
  const [count, setCount] = useState(0);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!admin) return;
    const controller = new AbortController();
    load(controller.signal).then(
      (next) => {
        if (!controller.signal.aborted) setCount(next);
      },
      () => {},
    );
    return () => controller.abort();
  }, [admin, load, tick, me.memberId]);

  const refresh = useCallback(() => setTick((n) => n + 1), []);
  const value = useMemo<PendingCount>(() => ({ count: admin ? count : 0, refresh }), [admin, count, refresh]);
  return <PendingCountContext.Provider value={value}>{children}</PendingCountContext.Provider>;
}

/** PendingCountProvider 밖에서는 0과 아무것도 하지 않는 refresh를 돌려준다. */
export function usePendingCount(): PendingCount {
  return useContext(PendingCountContext);
}
