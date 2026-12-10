import { defineConfig } from '@playwright/test';

import { E2E_FAKE_EAT_ORIGIN, E2E_FAKE_EAT_PORT, E2E_FAKE_SERVER_PORT, E2E_SITE_ORIGIN } from './e2e/ports.mjs';

export default defineConfig({
  testDir: './e2e',
  // 진짜 Nest에 붙는 새 업체 한 바퀴는 web 인증 harness가 따로 돌린다(playwright.journey.config.ts).
  testIgnore: 'journey.spec.ts',
  fullyParallel: false,
  workers: 1,
  reporter: 'line',
  outputDir: 'test-results',
  metadata: { fakeEatOrigin: E2E_FAKE_EAT_ORIGIN, siteOrigin: E2E_SITE_ORIGIN },
  use: { trace: 'retain-on-failure' },
  webServer: [
    {
      command: 'node fake-eat/serve.mjs',
      url: `${E2E_FAKE_EAT_ORIGIN}/health`,
      env: { EATBID_FAKE_EAT_PORT: E2E_FAKE_EAT_PORT },
      reuseExistingServer: false,
      timeout: 15_000,
    },
    {
      // 진짜 사이트·Server 대신 쓰는 가짜다. 확장 시험 빌드(scripts/build-for-e2e.mjs)가 사이트 주소를 이리로 넣는다.
      command: 'node e2e/fake-server.mjs',
      url: `${E2E_SITE_ORIGIN}/health`,
      env: { EATBID_FAKE_SERVER_PORT: E2E_FAKE_SERVER_PORT },
      reuseExistingServer: false,
      timeout: 15_000,
    },
  ],
});
