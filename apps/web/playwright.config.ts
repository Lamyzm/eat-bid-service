import { defineConfig } from '@playwright/test';

import { signedInStorageState } from './e2e/support/session-fixture';
import { BUN_WITH_TEST_CLOCK, nodeWithTestClock } from './e2e/support/test-clock';

const HOST = '127.0.0.1';
// 기본 포트는 CI와 저장소 문서가 쓰는 값이다. 운영체제가 특정 대역을 예약해 둔 개발 기기에서도 같은
// 스위트를 돌릴 수 있도록 환경 값으로만 바꾼다. 값을 바꿔도 스위트의 판정은 달라지지 않는다.
const WEB_PORT = process.env.EATBID_E2E_WEB_PORT ?? '3101';
const FIXTURE_PORT = process.env.EATBID_FIXTURE_PORT ?? '4410';
const WEB_ORIGIN = `http://${HOST}:${WEB_PORT}`;
const FIXTURE_ORIGIN = `http://${HOST}:${FIXTURE_PORT}`;
const FIXTURE_START_TIMEOUT_MILLISECONDS = 30_000;
const WEB_START_TIMEOUT_MILLISECONDS = 120_000;

export default defineConfig({
  testDir: './e2e',
  // 캐시 스위트는 프로덕션 build로만 의미가 있다. 여기서 함께 돌면 dev 모드 결과를 배포 동작의
  // 증거로 착각하게 되므로 config 자체를 나눈다(playwright.cache.config.ts).
  // 메뉴 즉시 이동도 링크가 틀을 미리 받는 프로덕션 build에서만 뜻이 있다(#366).
  testIgnore: [
    '**/cache-invalidation.spec.ts',
    '**/menu-instant.spec.ts',
    // 링크를 미리 받는 프로덕션 build에서만 뜻이 있다(#1399).
    '**/unopened-prefetch.spec.ts',
    '**/landing-static.spec.ts',
    '**/login-static.spec.ts',
    '**/landing-narrow.spec.ts',
    '**/firm-pages-closed.spec.ts',
    // 화면 결함 막기(#1166)는 프로덕션 build·운영 규모 fixture에서만 뜻이 있다(playwright.guards.config.ts·first-visit config).
    '**/screen-guards-*.spec.ts',
    '**/first-visit-budget.spec.ts'
  ],
  // 개발 서버는 화면을 처음 열 때 그 자리에서 컴파일한다. CI 기기에서는 3.5~4.7초가 걸려 기본 기다림(5초)을 넘기도 하고,
  // 조각마다 서버를 새로 띄우므로 어느 시험이 처음 여는지도 조각 계획에 따라 바뀐다. 그래서 기다리는 상한만 늘린다.
  // 화면이 얼마나 빨리 뜨는지는 프로덕션 build로 도는 config(guards·first-visit)가 따로 잰다.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'line',
  outputDir: 'test-results/foundation',
  // 요청 수를 세는 스위트는 config가 어느 것이든 같은 이름으로 fixture origin을 찾는다. 스위트가 특정
  // config 파일을 import하면 dev·프로덕션 두 config에서 같은 파일을 돌릴 수 없다.
  metadata: { fixtureOrigin: FIXTURE_ORIGIN, productionBuild: false },
  use: {
    baseURL: WEB_ORIGIN,
    browserName: 'chromium',
    trace: 'retain-on-failure',
    // 업무 화면은 로그인해야 열린다. 화면을 검사하는 스위트는 로그인 상태에서 시작하고, 게이트 자체를
    // 검사하는 스위트만 이 상태를 비운다.
    storageState: signedInStorageState(HOST)
  },
  webServer: [
    {
      command: `${BUN_WITH_TEST_CLOCK} e2e/support/auction-contract-fixture-server.ts`,
      url: `${FIXTURE_ORIGIN}/health`,
      env: { EATBID_FIXTURE_PORT: FIXTURE_PORT },
      reuseExistingServer: false,
      timeout: FIXTURE_START_TIMEOUT_MILLISECONDS
    },
    {
      command: `pnpm exec next dev --hostname ${HOST} --port ${WEB_PORT}`,
      url: WEB_ORIGIN,
      env: {
        ...nodeWithTestClock,
        API_URL: FIXTURE_ORIGIN,
        NEXT_PUBLIC_SENTRY_DISABLED: 'true',
        // 업체 화면(#1005)을 연 web이다. 닫힌 web(운영 기본)은 프로덕션 build 스위트(playwright.cache.config.ts)가 본다.
        EATBID_FIRM_PAGES: 'on',
        // 재설계 부품 미리보기(#1177)를 연 web이다. 개발 서버에서만 열리고 프로덕션 build는 값이 있어도 404다(`parts-preview.ts`).
        EATBID_PARTS_PREVIEW: 'on'
      },
      reuseExistingServer: false,
      timeout: WEB_START_TIMEOUT_MILLISECONDS
    }
  ]
});
