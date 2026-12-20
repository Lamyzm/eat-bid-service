import { defineConfig } from '@playwright/test';

// 첫 접속 속도 예산(#1166). harness(`scripts/first-visit-e2e.ts`)가 합성 운영 규모 DB와 갓 띄운 Nest를 열고 이 config를 child로 부른다.
// web은 프로덕션 build를 갓 띄운다 — dev 모드는 화면마다 즉석 컴파일이 붙어 첫 접속 숫자가 배포와 다르다.
const WEB_PORT = process.env.EATBID_FIRST_VISIT_WEB_PORT ?? '3148';
const WEB_ORIGIN = `http://127.0.0.1:${WEB_PORT}`;
const API_ORIGIN = process.env.EATBID_FIRST_VISIT_API_ORIGIN ?? '';
const WEB_START_TIMEOUT_MILLISECONDS = 600_000;

export default defineConfig({
  testDir: './e2e',
  testMatch: ['first-visit-budget.spec.ts'],
  fullyParallel: false,
  workers: 1,
  reporter: 'line',
  outputDir: 'test-results/first-visit',
  metadata: { apiOrigin: API_ORIGIN, productionBuild: true },
  use: {
    baseURL: WEB_ORIGIN,
    browserName: 'chromium',
    // 세션 쿠키는 메모리로만 오간다. trace는 그 값을 파일로 남기므로 켜지 않는다.
    trace: 'off'
  },
  webServer: [
    {
      command: `pnpm exec next build && pnpm exec next start --hostname 127.0.0.1 --port ${WEB_PORT}`,
      url: WEB_ORIGIN,
      env: { API_URL: API_ORIGIN, NEXT_PUBLIC_SENTRY_DISABLED: 'true', EATBID_FIRM_PAGES: 'on' },
      reuseExistingServer: false,
      timeout: WEB_START_TIMEOUT_MILLISECONDS
    }
  ]
});
