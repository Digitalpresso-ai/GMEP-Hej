import { useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { failureOf, isAbort } from '../../forms/validation';
import { useSession } from '../../session/session';

export type Loadable<T> = {
  data: T | null;
  error: string | null;
  reload: () => void;
  setData: (update: (prev: T | null) => T | null) => void;
};

/**
 * 관리 탭의 목록을 불러온다. deps가 바뀌거나 reload를 부르면 다시 요청하고, 화면을 떠나면 요청을 취소한다.
 * 권한 오류면 세션을 다시 확인해 접근 안내로 바뀌게 한다.
 */
export function useAdminLoad<T>(load: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[]): Loadable<T> {
  const { refresh } = useSession();
  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (value) => {
        setDataState(value);
        setError(null);
      },
      (cause: unknown) => {
        if (isAbort(cause) || controller.signal.aborted) return;
        if (cause instanceof ApiError && (cause.code === 'unauthenticated' || cause.code === 'forbidden')) void refresh();
        setError(failureOf(cause).message);
      },
    );
    return () => controller.abort();
    // load는 호출하는 쪽이 매번 새로 만드는 함수라 deps로 다시 요청할 시점을 정한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, refresh, ...deps]);

  return { data, error, reload: () => setAttempt((n) => n + 1), setData: setDataState };
}
