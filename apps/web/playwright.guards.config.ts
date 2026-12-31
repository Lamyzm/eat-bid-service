import { defineConfig } from '@playwright/test';

import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './e2e/support/session-fixture';
import { BUN_WITH_TEST_CLOCK, nodeWithTestClock } from './e2e/support/test-clock';

// 화면 결함 막기(#1166): 커서·상태·흔들림·누를 때 멈춤을 프로덕션 build에서 잰다. dev 모드는 React 개발 검사와 즉석 컴파일이
// 메인 스레드를 잡아 long task와 흔들림이 배포와 다르게 나온다 — dev에서 잰 숫자는 증거가 아니다.
// fixture는 운영과 같은 규모를 흉내 낸다: 사업장 10곳 계정(`fixture-owner-10` 쿠키)과 긴 목록(표본 줄 12벌). 운영의 `전체 N곳` 단추
// 183개 같은 무게가 있어야 누를 때 멈춤이 드러난다. 다른 스위트와 동시에 돌 수 있게 포트를 따로 쓴다.
const HOST = '127.0.0.1';
const WEB_PORT = process.env.EATBID_GUARDS_WEB_PORT ?? '3103';
const WEB_ORIGIN = `http://${HOST}:${WEB_PORT}`;
const FIXTURE_PORT = process.env.EATBID_GUARDS_FIXTURE_PORT ?? '4412';
const FIXTURE_ORIGIN = `http://${HOST}:${FIXTURE_PORT}`;
const FIXTURE_START_TIMEOUT_MILLISECONDS = 30_000;
// 프로덕션 build 한 번이 이 스위트의 비용이다.
const WEB_START_TIMEOUT_MILLISECONDS = 600_000;
/** 긴 목록 벌 수다. 표본 줄 수 × 이 수가 하루 목록 길이다(운영 성수기 하루 100건 남짓). */
export const GUARD_LONG_BOARD_COPIES = '12';

export default defineConfig({
  testDir: './e2e',
  testMatch: ['**/screen-guards-*.spec.ts'],
  fullyParallel: false,
  workers: 1,
  reporter: 'line',
  outputDir: 'test-results/guards',
  metadata: { fixtureOrigin: FIXTURE_ORIGIN, productionBuild: true },
  use: {
    baseURL: WEB_ORIGIN,
    browserName: 'chromium',
    trace: 'retain-on-failure',
    storageState: signedInStorageState(HOST, `${OWNER_SESSION_COOKIE_PREFIX}10`)
  },
  webServer: [
    {
      command: `${BUN_WITH_TEST_CLOCK} e2e/support/auction-contract-fixture-server.ts`,
      url: `${FIXTURE_ORIGIN}/health`,
      env: {
        EATBID_FIXTURE_PORT: FIXTURE_PORT,
        EATBID_FIXTURE_LONG_BOARD: GUARD_LONG_BOARD_COPIES
      },
      reuseExistingServer: false,
      timeout: FIXTURE_START_TIMEOUT_MILLISECONDS
    },
    {
      command: `pnpm exec next build && pnpm exec next start --hostname ${HOST} --port ${WEB_PORT}`,
      url: WEB_ORIGIN,
      env: {
        ...nodeWithTestClock,
        API_URL: FIXTURE_ORIGIN,
        NEXT_PUBLIC_SENTRY_DISABLED: 'true',
        EATBID_FIRM_PAGES: 'on'
      },
      reuseExistingServer: false,
      timeout: WEB_START_TIMEOUT_MILLISECONDS
    }
  ]
});
