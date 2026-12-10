import { defineConfig } from '@playwright/test';

// 인증 E2E는 실제 Nest 조립과 일회용 PostgreSQL을 쓰므로 정적 fixture 스위트(3101/4410)와 포트를 나눈다.
// 같은 포트를 쓰면 다른 작업이 띄운 fixture 서버 위에서 인증 결과를 관측하게 된다.
// 기본 포트는 CI(Linux)의 값이다. harness(`scripts/auth-e2e.ts`)가 같은 환경 값으로 Nest의 CORS 허용 origin을 맞춘다.
const WEB_PORT = process.env.EATBID_AUTH_E2E_WEB_PORT ?? '3147';
const WEB_ORIGIN = `http://127.0.0.1:${WEB_PORT}`;
const WEB_START_TIMEOUT_MILLISECONDS = 180_000;

export default defineConfig({
  testDir: './e2e',
  // 계정 격리를 먼저, 새 업체 한 바퀴(#530)를 다음에 돈다. 같은 DB·같은 Nest를 쓰지만 번호와 계정이 겹치지 않는다.
  testMatch: ['account-setup.spec.ts', 'new-firm-journey.spec.ts'],
  fullyParallel: false,
  workers: 1,
  reporter: 'line',
  outputDir: 'test-results/auth',
  use: {
    baseURL: WEB_ORIGIN,
    browserName: 'chromium',
    // 세션 쿠키는 메모리로만 오간다. trace와 storageState는 그 값을 파일로 남기므로 켜지 않는다.
    trace: 'off'
  },
  webServer: [
    {
      command: `pnpm exec next dev --hostname 127.0.0.1 --port ${WEB_PORT}`,
      url: WEB_ORIGIN,
      env: {
        // Bun harness가 NODE_ENV=test로 실행되지만 config/api-rewrites.ts는 development에서만 rewrite를
        // 만든다. 상속하면 `/api/**`가 Nest에 닿지 않아 인증 실패와 배선 누락을 구분할 수 없다.
        NODE_ENV: 'development',
        API_URL: process.env.EATBID_E2E_API_ORIGIN ?? '',
        NEXT_PUBLIC_SENTRY_DISABLED: 'true'
      },
      reuseExistingServer: false,
      timeout: WEB_START_TIMEOUT_MILLISECONDS
    }
  ]
});
