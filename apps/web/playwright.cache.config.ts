import { defineConfig } from '@playwright/test';

import { signedInStorageState } from './e2e/support/session-fixture';

// dev 모드의 `use cache` 수명은 프로덕션과 다르다. dev에서 통과한 캐시 테스트는 배포된 동작의
// 증거가 아니므로 이 스위트만 `next build && next start`로 돈다(ADR 0036, 판정 §4).
// 기존 두 스위트와 동시에 돌 수 있도록 web·fixture 포트를 모두 따로 쓴다.
const HOST = '127.0.0.1';
// 기본 포트는 CI와 저장소 문서가 쓰는 값이다. 운영체제가 특정 대역을 예약해 둔 개발 기기에서도 같은
// 스위트를 돌릴 수 있도록 환경 값으로만 바꾼다. 값을 바꿔도 스위트의 판정은 달라지지 않는다.
const WEB_PORT = process.env.EATBID_CACHE_WEB_PORT ?? '3102';
const WEB_ORIGIN = `http://${HOST}:${WEB_PORT}`;
const FIXTURE_PORT = process.env.EATBID_CACHE_FIXTURE_PORT ?? '4411';
const FIXTURE_ORIGIN = `http://${HOST}:${FIXTURE_PORT}`;
const FIXTURE_START_TIMEOUT_MILLISECONDS = 30_000;
// 프로덕션 build 한 번이 이 스위트의 비용이다. 그 비용을 내는 이유가 dev와 다른 캐시 수명이다.
const WEB_START_TIMEOUT_MILLISECONDS = 600_000;

// fixture 전용 토큰이다. 운영 값은 Infisical `/runtime/web`에만 있으며 저장소에 들어오지 않는다.
export const CACHE_REVALIDATE_TOKEN = 'cache-e2e-fixture-token';

export default defineConfig({
  testDir: './e2e',
  // 앞 세 스위트는 프로덕션 build에서만 뜻이 있다. dev는 요청마다 shell을 다시 만들어 서버 렌더 횟수가
  // 배포와 다르고, `use cache` 수명도 다르며, 링크가 다음 화면 틀을 미리 받지 않는다(#366).
  testMatch: [
    '**/cache-invalidation.spec.ts',
    '**/server-read-reuse.spec.ts',
    '**/menu-instant.spec.ts',
    // 링크를 미리 받는 동작이 값을 정하지 않는지는 미리 받는 프로덕션 build만 말해 준다(#1399).
    '**/unopened-prefetch.spec.ts',
    // 랜딩 두 벌이 정적 화면인지는 프로덕션 build만 말해 준다(#1269).
    '**/landing-static.spec.ts',
    '**/login-static.spec.ts',
    '**/landing-narrow.spec.ts',
    // 업체 화면 플래그를 켜지 않은 web(운영 기본)에서 업체 화면과 그리로 가는 길이 닫혀 있는지 본다(#1005).
    '**/firm-pages-closed.spec.ts'
  ],
  fullyParallel: false,
  workers: 1,
  reporter: 'line',
  outputDir: 'test-results/cache',
  metadata: { fixtureOrigin: FIXTURE_ORIGIN, productionBuild: true },
  use: {
    baseURL: WEB_ORIGIN,
    browserName: 'chromium',
    trace: 'retain-on-failure',
    // 캐시 스위트도 업무 화면을 열어야 하므로 같은 로그인 상태에서 시작한다.
    storageState: signedInStorageState(HOST)
  },
  webServer: [
    {
      command: 'bun e2e/support/auction-contract-fixture-server.ts',
      url: `${FIXTURE_ORIGIN}/health`,
      env: { EATBID_FIXTURE_PORT: FIXTURE_PORT },
      reuseExistingServer: false,
      timeout: FIXTURE_START_TIMEOUT_MILLISECONDS
    },
    {
      command: `pnpm exec next build && pnpm exec next start --hostname ${HOST} --port ${WEB_PORT}`,
      url: WEB_ORIGIN,
      env: {
        API_URL: FIXTURE_ORIGIN,
        NEXT_PUBLIC_SENTRY_DISABLED: 'true',
        EATBID_CACHE_REVALIDATE_TOKEN: CACHE_REVALIDATE_TOKEN
      },
      reuseExistingServer: false,
      timeout: WEB_START_TIMEOUT_MILLISECONDS
    }
  ]
});

export { FIXTURE_ORIGIN };
