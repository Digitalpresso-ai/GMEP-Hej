import { meResponseSchema, type MeResponse } from '@gmep-hej/contracts';
import { apiRequest } from './client';

/** 현재 로그인 상태. 비로그인은 { role: 'anon' } */
export function getMe(signal?: AbortSignal): Promise<MeResponse> {
  return apiRequest('/api/me', meResponseSchema, { signal });
}
