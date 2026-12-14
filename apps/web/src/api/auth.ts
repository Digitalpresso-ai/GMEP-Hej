import { apiSend } from './client';

/** 세션 쿠키를 지운다. 성공 후 useSession().refresh()로 상태를 다시 조회한다. */
export function logout(): Promise<void> {
  return apiSend('/api/auth/logout', { method: 'POST' });
}
