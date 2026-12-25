/**
 * @module 책임: 화면마다 캐시 빈 첫 접속의 '본문 완료' 시간을 재고 예산(`support/first-visit-budgets.ts`)을 넘으면 실패한다(#1166).
 *
 * 본문 완료 = 본문 데이터가 화면에 다 그려진 때다. HTML 완료(`responseEnd`)만 보면 운영 대부분이 1.5초 안쪽인데 사장님 체감은
 * "모든 페이지가 느리다"였다(12-20 운영 실측) — 늦음은 HTML 뒤 브라우저 쪽 데이터 요청과 그리기에 있다. 그래서 넷 가운데 가장 늦은 때를 쓴다:
 * HTML 완료, 화면 틀 안 뼈대가 마지막으로 걷힌 때, 마지막 `/api` 응답이 끝난 때, LCP. 화면마다 갓 만든 브라우저 문맥(캐시·쿠키 저장소 빔)으로 **한 번만** 연다 — 같은 화면을 다시 열어 잰 warm 숫자는
 * 증거가 아니다(#1162가 0.35초로 보고한 화면이 운영 첫 접속 8.8초였다). 견주어 보도록 두 번째 열기도 재지만 판정에는 쓰지 않는다.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Browser } from '@playwright/test';

import { FIRST_VISIT_SCREENS, firstVisitPath } from './support/first-visit-budgets';
import { forwardApi } from './support/screen-guard-screens';
import { SESSION_COOKIE_NAME } from './support/session-fixture';

const COOKIE = process.env.EATBID_FIRST_VISIT_COOKIE ?? '';
const IDS = {
  auctionId: process.env.EATBID_FIRST_VISIT_AUCTION_ID ?? '',
  organizationId: process.env.EATBID_FIRST_VISIT_ORGANIZATION_ID ?? '',
  firmId: process.env.EATBID_FIRST_VISIT_FIRM_ID ?? ''
};
const RESULTS_FILE = path.join('test-results', 'first-visit', 'results.json');

type Visit = {
  /** 서버가 문서를 처음 내보낸 때다. 갓 띄운 서버의 첫 요청 비용은 여기에 실린다. */
  readonly firstByteMilliseconds: number;
  readonly htmlMilliseconds: number;
  readonly apiMilliseconds: number;
  readonly lcpMilliseconds: number;
  readonly bodyMilliseconds: number;
  /** 본문이 설 때까지 부른 `/api` 요청이다. 오래 걸린 것부터 적는다. 예산을 넘었을 때 어느 읽기가 늦었는지 이 줄에서 본다. */
  readonly requests: readonly string[];
  /** 본문이 끝내 서지 않았으면 그 까닭(실패한 `/api` 응답, 뼈대가 남은 칸)이다. 예산 판정에서 실패로 센다. */
  readonly stuck?: string;
};

/** 뼈대가 이만큼 지나도 남으면 본문이 서지 않은 것으로 본다. */
const BODY_TIMEOUT_MILLISECONDS = 45_000;

/** 캐시 빈 문맥 하나로 화면을 한 번 연다. 뼈대가 걷힌 마지막 때를 프레임마다 적는 기록기를 문서보다 먼저 건다. */
async function visit(browser: Browser, url: string): Promise<Visit> {
  const baseURL = String(test.info().project.use.baseURL);
  const context = await browser.newContext({ baseURL });
  try {
    await context.addCookies([
      {
        name: SESSION_COOKIE_NAME,
        value: COOKIE,
        domain: '127.0.0.1',
        path: '/',
        httpOnly: true,
        sameSite: 'Lax'
      }
    ]);
    await forwardApi(context, String(test.info().config.metadata.apiOrigin));
    await context.addInitScript(() => {
      const target = window as unknown as { eatbidBodyDone: number | null; eatbidLcp: number };
      target.eatbidBodyDone = null;
      target.eatbidLcp = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          target.eatbidLcp = Math.max(target.eatbidLcp, entry.startTime);
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      let waiting = true;
      const tick = () => {
        const frame = document.querySelector('[data-page-frame]');
        const skeleton = document.querySelector('[data-page-frame] [data-slot="skeleton"]');
        const ready = frame !== null && skeleton === null;
        if (ready && waiting) target.eatbidBodyDone = performance.now();
        waiting = !ready;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const page = await context.newPage();
    const failedApi: string[] = [];
    page.on('response', (response) => {
      const { pathname } = new URL(response.url());
      if (pathname.startsWith('/api/') && response.status() >= 400)
        failedApi.push(`${response.status()} ${pathname}`);
    });
    page.on('requestfailed', (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith('/api/'))
        failedApi.push(`${request.failure()?.errorText ?? '실패'} ${pathname}`);
    });
    await page.goto(url, { waitUntil: 'load', timeout: 60_000 });
    await page.waitForLoadState('networkidle', { timeout: 60_000 });
    let stuck: string | undefined;
    try {
      await expect(page.locator('[data-page-frame] [data-slot="skeleton"]')).toHaveCount(0, {
        timeout: BODY_TIMEOUT_MILLISECONDS
      });
    } catch {
      // 한 화면이 서지 않아도 다른 화면은 잰다. 어느 칸이 왜 남았는지 적어 두어야 고칠 사람이 추측하지 않는다.
      const where = await page.evaluate(() =>
        [...document.querySelectorAll('[data-page-frame] [data-slot="skeleton"]')]
          .map((node) =>
            node.closest('section,[aria-label],[data-slot]:not([data-slot="skeleton"])')
          )
          .map(
            (node) =>
              node?.getAttribute('aria-label') ??
              node?.getAttribute('data-slot') ??
              node?.tagName ??
              '?'
          )
          .filter((value, index, all) => all.indexOf(value) === index)
          .slice(0, 5)
          .join(', ')
      );
      const slowest = await page.evaluate(() =>
        (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
          .filter((entry) => new URL(entry.name).pathname.startsWith('/api/'))
          .toSorted((left, right) => right.duration - left.duration)
          .slice(0, 2)
          .map((entry) => `${new URL(entry.name).pathname} ${Math.round(entry.duration)}ms`)
          .join(', ')
      );
      failedApi.push(`가장 느린 API: ${slowest || '없음'}`);
      stuck = `뼈대가 ${BODY_TIMEOUT_MILLISECONDS / 1000}초 넘게 남음(칸: ${where}; 실패한 API: ${failedApi.join(', ') || '없음'})`;
    }
    const measured = await page.evaluate(() => {
      const navigation = performance.getEntriesByType(
        'navigation'
      )[0] as PerformanceNavigationTiming;
      const target = window as unknown as { eatbidBodyDone: number | null; eatbidLcp: number };
      const skeletonGone = target.eatbidBodyDone ?? navigation.responseEnd;
      // 본문이 선 뒤에 시작한 요청(주기적으로 다시 읽기)은 첫 접속 본문의 몫이 아니다.
      const reads = (
        performance.getEntriesByType('resource') as PerformanceResourceTiming[]
      ).filter(
        (entry) =>
          new URL(entry.name).pathname.startsWith('/api/') && entry.startTime <= skeletonGone
      );
      const api = Math.max(0, ...reads.map((entry) => entry.responseEnd));
      return {
        firstByteMilliseconds: Math.round(navigation.responseStart),
        htmlMilliseconds: Math.round(navigation.responseEnd),
        apiMilliseconds: Math.round(api),
        lcpMilliseconds: Math.round(target.eatbidLcp),
        requests: reads
          .toSorted((left, right) => right.duration - left.duration)
          .map(
            (entry) =>
              `${new URL(entry.name).pathname} ${Math.round(entry.duration)}ms(${Math.round(entry.startTime)}ms에 시작)`
          ),
        bodyMilliseconds: Math.round(
          Math.max(navigation.responseEnd, skeletonGone, api, target.eatbidLcp)
        )
      };
    });
    return stuck === undefined ? measured : { ...measured, stuck };
  } finally {
    // 본문이 선 뒤 시작한 요청이 아직 넘어가는 중일 수 있다. 먼저 놓아 주지 않으면 닫힌 문맥에 답하다가 시험이 실패한다.
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
}

test('화면마다 캐시 빈 첫 접속의 본문 완료가 예산 안이다', async ({ browser }) => {
  test.setTimeout(600_000);
  expect(
    COOKIE,
    'harness가 세션 쿠키를 넘기지 않았습니다(scripts/first-visit-e2e.ts로 실행)'
  ).not.toBe('');
  const rows: { name: string; path: string; budget: number; cold: Visit; warm: Visit }[] = [];
  for (const screen of FIRST_VISIT_SCREENS) {
    const url = firstVisitPath(screen, IDS);
    const cold = await visit(browser, url);
    const warm = await visit(browser, url);
    rows.push({ name: screen.name, path: url, budget: screen.budgetMilliseconds, cold, warm });
  }
  mkdirSync(path.dirname(RESULTS_FILE), { recursive: true });
  writeFileSync(RESULTS_FILE, `${JSON.stringify(rows, null, 2)}\n`);
  const table = rows
    .map(
      (row) =>
        `${row.name.padEnd(10)} 첫 HTML ${row.cold.htmlMilliseconds}ms · 첫 마지막 API ${row.cold.apiMilliseconds}ms · 첫 LCP ${row.cold.lcpMilliseconds}ms · 첫 본문 ${row.cold.bodyMilliseconds}ms · 다시 본문 ${row.warm.bodyMilliseconds}ms · 예산 ${row.budget}ms${row.cold.stuck === undefined ? '' : ` · ${row.cold.stuck}`}\n  첫 접속 HTML 첫 바이트 ${row.cold.firstByteMilliseconds}ms · 브라우저 요청: ${row.cold.requests.join(', ') || '없음'}`
    )
    .join('\n');
  await test.info().attach('첫 접속 측정', { body: table, contentType: 'text/plain' });
  process.stdout.write(`[first-visit]\n${table}\n`);
  const over = rows.filter(
    (row) => row.cold.stuck !== undefined || row.cold.bodyMilliseconds > row.budget
  );
  expect(
    over.map((row) =>
      row.cold.stuck === undefined
        ? `${row.name} ${row.cold.bodyMilliseconds}ms > ${row.budget}ms`
        : `${row.name} ${row.cold.stuck}`
    ),
    `첫 접속 예산을 넘은 화면이 있습니다:\n${table}`
  ).toEqual([]);
});
