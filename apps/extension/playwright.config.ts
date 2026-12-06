import { defineConfig } from '@playwright/test';

// 이 PC(Windows)는 4401~4600을 예약해 두어 열린 4601~4617 대역의 값을 기본으로 쓴다. 다른 기기는 환경 값으로 바꾼다.
const FAKE_EAT_PORT = process.env.EATBID_FAKE_EAT_PORT ?? '4611';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  reporter: 'line',
  outputDir: 'test-results',
  metadata: { fakeEatOrigin: `http://127.0.0.1:${FAKE_EAT_PORT}` },
  use: { trace: 'retain-on-failure' },
  webServer: {
    command: 'node fake-eat/serve.mjs',
    url: `http://127.0.0.1:${FAKE_EAT_PORT}/health`,
    env: { EATBID_FAKE_EAT_PORT: FAKE_EAT_PORT },
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
