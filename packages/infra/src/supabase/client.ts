import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** API 서버가 Supabase에 접속할 때 쓰는 값. container가 환경변수에서 읽어 넘긴다. */
export interface SupabaseConnectionConfig {
  /** 예: 'https://project-ref.supabase.co' 또는 로컬 스택 'http://127.0.0.1:54321' */
  readonly url: string;
  /** 사용자 세션 호출(로그인, 세션 갱신, 재설정 메일)에 쓴다. */
  readonly publishableKey: string;
  /** 관리자 호출(계정 생성·삭제, 비밀번호 변경)과 Storage에 쓴다. 서버 밖으로 내보내지 않는다. */
  readonly secretKey: string;
  /** 테스트에서 가짜 fetch를 넣는다. 생략하면 전역 fetch를 쓴다. */
  readonly fetch?: typeof fetch;
}

/**
 * 서버 전용 클라이언트. 세션을 저장하지 않고 자동 갱신하지 않는다.
 * 세션은 API가 쿠키로 보관하고 호출할 때마다 넘긴다.
 */
export function createServerClient(config: SupabaseConnectionConfig, key: string): SupabaseClient {
  return createClient(config.url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    ...(config.fetch ? { global: { fetch: config.fetch } } : {}),
  });
}
