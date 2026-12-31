/**
 * @module 책임: 화면 결함 막기 e2e(#1166)에서 여닫을 때마다 가장 긴 메인 스레드 작업을 재고, 새 화면에서 다시 잰 값과 견줘
 * 두 번 다 한도를 넘은 회차가 있는지 가른다(#1577).
 */
import type { Page } from '@playwright/test';

type LongTaskWindow = { eatbidGuardLong: { start: number; duration: number }[] };

async function armLongTasks(page: Page): Promise<void> {
  await page.evaluate(() => {
    const target = window as unknown as LongTaskWindow;
    target.eatbidGuardLong = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        target.eatbidGuardLong.push({ start: entry.startTime, duration: entry.duration });
    }).observe({ type: 'longtask', buffered: false });
  });
}

async function longestSince(page: Page, since: number): Promise<number> {
  return page.evaluate(
    (from) =>
      Math.max(
        0,
        ...(window as unknown as LongTaskWindow).eatbidGuardLong
          .filter((task) => task.start >= from)
          .map((task) => task.duration)
      ),
    since
  );
}

/** 떠 있는 화면에서 `times`번 열고 Esc로 닫으며 회차마다 가장 긴 작업(ms)을 돌려준다. */
export async function measureOpens(
  page: Page,
  open: (page: Page, attempt: number) => Promise<void>,
  times: number
): Promise<readonly number[]> {
  await armLongTasks(page);
  const durations: number[] = [];
  for (let attempt = 0; attempt < times; attempt += 1) {
    const since = await page.evaluate(() => performance.now());
    await open(page, attempt);
    // 연 뒤 그림이 다 그려질 때까지 두 프레임을 기다려 그 사이 작업까지 센다.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    );
    await page.waitForTimeout(200);
    durations.push(Math.round(await longestSince(page, since)));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
  return durations;
}

/**
 * 같은 회차가 두 번 다 한도를 넘었는지다. 화면이 무거우면 새로 열어도 같은 회차에서 다시 넘고, 한 번만 튄 값(가비지 수집, 실행기의
 * 순간 부하)은 다시 나오지 않는다. 회차를 섞어 견주면 서로 다른 때에 튄 두 값이 위반이 된다.
 */
export function exceedsTwice(
  first: readonly number[],
  second: readonly number[],
  limit: number
): boolean {
  return first.some((duration, attempt) => duration > limit && (second[attempt] ?? 0) > limit);
}
