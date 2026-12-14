import type { MeResponse } from '@gmep-hej/contracts';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { ToastProvider } from '../src/components/toast';
import { SessionProvider } from '../src/session/session';

/** 역할 4종과 반려 상태의 가짜 /api/me 응답 */
export const ME: Record<'anon' | 'pending' | 'rejected' | 'approved' | 'admin', MeResponse> = {
  anon: { role: 'anon' },
  pending: { role: 'pending', memberId: 'm-pending', status: 'pending', name: '홍길동' },
  rejected: { role: 'pending', memberId: 'm-rejected', status: 'rejected', name: '김철수' },
  approved: { role: 'approved', memberId: 'm-approved', status: 'approved', name: '이영희' },
  admin: { role: 'admin', memberId: 'm-admin', status: 'approved', name: '박관리' },
};

/** 고정된 me로 SessionProvider·ToastProvider·MemoryRouter를 감싸 렌더링한다. */
export function renderWithSession(ui: ReactNode, me: MeResponse, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SessionProvider fetchMe={async () => me}>
        <ToastProvider>{ui}</ToastProvider>
      </SessionProvider>
    </MemoryRouter>,
  );
}
