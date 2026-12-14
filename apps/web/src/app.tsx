import type { MeResponse } from '@gmep-hej/contracts';
import { ToastProvider } from './components/toast';
import { AppRoutes } from './routes';
import { SessionProvider } from './session/session';

export type AppProps = {
  /** 테스트에서 /api/me 조회를 바꿀 때 쓴다. */
  fetchMe?: (signal?: AbortSignal) => Promise<MeResponse>;
};

/** 라우터 바깥의 앱 본체. 라우터는 main.tsx(BrowserRouter)와 테스트(MemoryRouter)가 감싼다. */
export function App({ fetchMe }: AppProps) {
  return (
    <SessionProvider fetchMe={fetchMe}>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </SessionProvider>
  );
}
