import { defineConfig } from 'vitest/config';

// 패키지마다 vitest.config.ts를 두고 여기서 모아 실행한다.
// 각 패키지 설정은 test/integration/**을 제외한다. 통합 테스트는 vitest.integration.config.ts가 실행한다.
export default defineConfig({
  test: {
    projects: ['apps/*', 'packages/*'],
  },
});
