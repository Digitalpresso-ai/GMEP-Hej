import type { ReactNode } from 'react';

/** 시안 #conn: 화면 맨 위 연결 상태 안내 줄. */
export function ConnectionBanner({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="bg-soft p-2 text-center text-sm text-mute">
      {children}
    </div>
  );
}
