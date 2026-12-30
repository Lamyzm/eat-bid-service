/**
 * @module 책임: 한 번 누를 때 메인 스레드가 100ms 넘게 멈추지 않는지 프로덕션 build에서 잰다(#1166).
 *
 * 운영 실측(2026-12-20): 넣을 공고의 `전체 N곳`(Popover)을 열 때마다 메인 스레드가 345ms 멈췄다 — 같은 단추 183개를 가진 목록 전체가
 * 다시 그려졌다. 100ms는 누른 뒤 반응이 "바로"로 느껴지는 한계(RAIL 응답 기준)이고, 그보다 긴 long task가 하나라도 생기면 실패다.
 * fixture는 사업장 10곳 계정과 긴 목록이라(playwright.guards.config.ts) 운영과 같은 무게로 잰다.
 */
import { expect, test, type Page } from '@playwright/test';

import { TILE_CORNER } from './support/home/home-page';
import {
  pressResultTile,
  RESULT_TILES,
  tile,
  type ResultTileId
} from './support/result-board/page';
import {
  compareWithBaseline,
  describeComparison,
  readScreenGuardBaseline,
  recordFound
} from './support/screen-guard-baseline';
import { forwardApi, openGuardScreen } from './support/screen-guard-screens';

const baseline = readScreenGuardBaseline();

test.beforeEach(async ({ context }) => {
  await forwardApi(context, String(test.info().config.metadata.fixtureOrigin));
});
/** 한 번 누를 때 허용하는 가장 긴 메인 스레드 작업(ms)이다. */
const LONG_TASK_LIMIT_MILLISECONDS = 100;
/** 같은 단추를 몇 번 열어 보는지다. 첫 열기만 무겁고 나머지가 가벼운 부품도, 매번 무거운 부품도 잡는다. */
const OPEN_TIMES = 3;

async function armLongTasks(page: Page): Promise<void> {
  await page.evaluate(() => {
    const target = window as unknown as { eatbidGuardLong: { start: number; duration: number }[] };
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
        ...(
          window as unknown as { eatbidGuardLong: { start: number; duration: number }[] }
        ).eatbidGuardLong
          .filter((task) => task.start >= from)
          .map((task) => task.duration)
      ),
    since
  );
}

type Interaction = {
  readonly key: string;
  readonly path: string;
  readonly open: (page: Page, attempt: number) => Promise<void>;
};

/** 펼침판의 칸은 누르면 판 전체로 커지며 무거운 그림과 표를 새로 그린다. 칸마다 따로 재야 어느 칸이 멈추는지 보인다. */
const BOARDS = [
  {
    path: '/home',
    tiles: [
      { id: 'clock', title: '오늘 넣을 공고' },
      { id: 'results', title: '이번 달 낙찰' },
      { id: 'missed', title: 'eatbid 값이었다면 낙찰' },
      { id: 'rank', title: '낙찰 1위 업체' },
      { id: 'national', title: '전국 현황판' }
    ]
  },
  {
    // 마감 순 목록은 늘 펼쳐져 있는 바탕 칸이라 누를 것이 없다.
    path: '/work',
    tiles: [
      { id: 'due', title: '오늘 마감' },
      { id: 'area', title: '참가 제한 지역' },
      { id: 'item', title: '품목' },
      { id: 'value', title: 'eatbid 추천' }
    ]
  }
] as const;

/** 결과의 칸도 같은 펼침판이다. 첫 칸의 이름은 달마다 달라 자리로 찾는다(#1180). */
const openResultTile = (id: ResultTileId) => async (page: Page) => {
  await pressResultTile(page, id);
  await expect(tile(page, id)).toHaveAttribute('data-expanded');
};

const INTERACTIONS: readonly Interaction[] = [
  ...RESULT_TILES.map(({ id, name }) => ({
    key: `/results|${name} 펼치기`,
    path: '/results',
    open: openResultTile(id)
  })),
  ...BOARDS.flatMap(({ path, tiles }) =>
    tiles.map(({ id, title }) => ({
      key: `${path}|${title} 펼치기`,
      path,
      open: async (page: Page) => {
        const board = page.locator(`[data-tile="${id}"]`);
        await board.locator('[data-slot="tile-toggle"]').click(TILE_CORNER);
        await expect(board).toHaveAttribute('data-expanded');
      }
    }))
  )
];

for (const interaction of INTERACTIONS) {
  test(`${interaction.key}: 한 번 누를 때 100ms 넘게 멈추지 않는다`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1366, height: 900 });
    await openGuardScreen(page, interaction.path);
    await armLongTasks(page);
    const durations: number[] = [];
    for (let attempt = 0; attempt < OPEN_TIMES; attempt += 1) {
      const since = await page.evaluate(() => performance.now());
      await interaction.open(page, attempt);
      // 연 뒤 그림이 다 그려질 때까지 두 프레임을 기다려 그 사이 작업까지 센다.
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      );
      await page.waitForTimeout(200);
      durations.push(Math.round(await longestSince(page, since)));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    }
    const worst = Math.max(...durations);
    const found = worst > LONG_TASK_LIMIT_MILLISECONDS ? [interaction.key] : [];
    const comparison = compareWithBaseline(
      found,
      baseline['interaction-long-task'] ?? [],
      interaction.key
    );
    recordFound('interaction-long-task', found);
    const failure = describeComparison('interaction-long-task', comparison);
    expect(
      failure === '',
      `${failure}\n열 때마다 가장 긴 작업: ${durations.join(', ')}ms (한도 ${LONG_TASK_LIMIT_MILLISECONDS}ms)`
    ).toBe(true);
  });
}
