/**
 * @module 책임: 브라우저 시험의 '지금'을 정하고, 시험이 쓰는 프로세스(시험 worker·fixture 서버·web 서버·브라우저)가 모두 그 시각에서 함께 흐르게 한다(#1597).
 *
 * 화면은 서버의 지금으로 이번 달을 정하는데 결과 시험 자료의 이번 달은 2026년 12월이다. 그래서 달이 바뀌면 화면을 고치지 않아도 시험이 실패했다. 이 파일을 읽는 config는 언제 돌려도 같은
 * 날의 화면을 본다. 실제 날짜로 돌려 보려면 환경 값 `EATBID_E2E_CLOCK_SHIFT_MS=0`을 준다.
 *
 * 한 곳이라도 실제 시각이면 어긋난다. 브라우저가 그러면 서버가 방금 읽은 답이 며칠 지난 것이 되어 화면이 다시 읽고, `page.clock`은 worker의 시각을 화면의 시각으로 쓴다.
 *
 * 나머지 config 셋은 결과가 달력에 묶이지 않고, 옮기면 도리어 어긋난다. `cache`는 프로덕션 build의 캐시 파일에 남은 실제 시각과 무효화한 시각을 견준다. `auth`와 `first-visit`은
 * harness가 띄운 Nest와 DB가 세션 만료와 자료의 지금을 정한다.
 */
import { pathToFileURL } from 'node:url';

import { chromium } from '@playwright/test';

import { CLOCK_SHIFT_VARIABLE, shiftClock } from './clock-shift.mjs';

/** 시험 자료의 이번 달(2026년 12월) 안의 수요일 낮이다. 시험이 도는 동안 자정을 넘거나 달이 바뀌지 않는다. */
const TESTS_START_AT = '2026-12-30T15:00:00+09:00';

// 주 프로세스가 config를 읽을 때 한 번 정한다. worker와 서버는 이 환경 값을 물려받아 같은 양을 쓴다.
process.env[CLOCK_SHIFT_VARIABLE] ??= String(Date.parse(TESTS_START_AT) - Date.now());
const shift = Number(process.env[CLOCK_SHIFT_VARIABLE]);

/** config의 `webServer.command` 앞부분이다. 뒤에 bun으로 돌릴 파일을 적는다. */
export const BUN_WITH_TEST_CLOCK = 'bun --preload ./e2e/support/clock-shift.mjs';

/** Node로 도는 서버의 `webServer.env`에 펼친다. Next가 따로 띄우는 프로세스까지 물려받는다. */
export const nodeWithTestClock = {
  NODE_OPTIONS: [
    process.env.NODE_OPTIONS,
    `--import=${pathToFileURL(require.resolve('./clock-shift.mjs')).href}`
  ]
    .filter(Boolean)
    .join(' ')
};

// spec마다 넣으면 새 spec이 빠뜨린다. `page`도 `browser.newContext()`도 이 자리를 지난다.
// 브라우저 context를 다시 쓰는 모드(`PW_TEST_REUSE_CONTEXT`)만 이 자리를 지나지 않는다. 그때는 `result-windows.spec.ts`의 지금을 견주는 시험이 실패한다.
if (shift !== 0) {
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async (launchOptions) => {
    const browser = await launch(launchOptions);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (contextOptions) => {
      const context = await newContext(contextOptions);
      await context.addInitScript(shiftClock, shift);
      return context;
    };
    return browser;
  };
}
