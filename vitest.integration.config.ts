import { defineConfig } from 'vitest/config';

// Supabase 로컬 스택이 실행 중일 때만 쓰는 통합 테스트. 테스트 파일이 없어도 성공으로 끝낸다.
export default defineConfig({
  test: {
    include: ['{apps,packages}/*/test/integration/**/*.test.{ts,tsx}'],
    passWithNoTests: true,
  },
});
