import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router';
import { IconButton } from '../components/button';
import { ConnectionBanner } from '../components/connection-banner';
import { useSession } from '../session/session';
import { PendingCountProvider, usePendingCount } from './pending-count';
import { TopNav } from './top-nav';

/** 화면 틀: 머리 영역 + 연결 안내 + 본문(main). 경로가 바뀌면 시안처럼 맨 위로 이동한다. */
export function AppShell() {
  return (
    <PendingCountProvider>
      <ShellLayout />
    </PendingCountProvider>
  );
}

function ShellLayout() {
  const { state, refresh } = useSession();
  const { count } = usePendingCount();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      <TopNav pendingCount={count} />
      {state === 'error' ? (
        <ConnectionBanner>
          동문회 서버에 연결하지 못했습니다. 네트워크를 확인해 주세요.{' '}
          <IconButton className="min-h-8 text-[14px] underline" onClick={() => void refresh()}>
            다시 시도
          </IconButton>
        </ConnectionBanner>
      ) : null}
      <main>
        <Outlet />
      </main>
    </>
  );
}
