import { defineConfig } from '@playwright/test';

import { E2E_FAKE_EAT_ORIGIN, E2E_FAKE_EAT_PORT } from './e2e/ports.mjs';

// 새 업체 한 바퀴(#530)의 확장 칸이다. 가짜 Server 대신 web 인증 harness(apps/web/scripts/auth-e2e.ts)가 띄운 진짜 Nest에 붙으므로
// 이 설정만으로는 돌지 않는다. harness가 세션 쿠키와 web 화면에서 읽은 값을 환경으로 넘긴다. 가짜 eaT만 여기서 띄운다.
export default defineConfig({
  testDir: './e2e',
  testMatch: 'journey.spec.ts',
  fullyParallel: false,
  workers: 1,
  reporter: 'line',
  outputDir: 'test-results/journey',
  metadata: { fakeEatOrigin: E2E_FAKE_EAT_ORIGIN },
  // 세션 쿠키가 trace에 남지 않게 끈다(web 인증 e2e와 같은 규칙).
  use: { trace: 'off' },
  webServer: [
    {
      command: 'node fake-eat/serve.mjs',
      url: `${E2E_FAKE_EAT_ORIGIN}/health`,
      env: { EATBID_FAKE_EAT_PORT: E2E_FAKE_EAT_PORT },
      reuseExistingServer: false,
      timeout: 15_000,
    },
  ],
});
