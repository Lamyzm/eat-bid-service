/** 홈을 보는 동안 새 결과가 들어오는 일을 시험이 만든다. 수집 표지와 홈 응답을 가로채 같은 build를 가리키게 한다. */
import type { Page } from '@playwright/test';

import type { MyWinnerRankingV1Response } from '@eatbid/contracts/api/v1/me';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

/** 수집 표지와 홈 응답이 가리키는 build를 시험이 정한다. 홈은 앞 build보다 낙찰을 한 건 더 세고, `failing`이면 다시 묻지 않는 실패를 답한다. */
export async function watchBuild(page: Page) {
  /** 가짜 홈 응답이 센 build다. */
  const state = { buildId: '40', homeReads: 0, failing: false };
  await answerStatus(page, () => state.buildId);
  await page.route('**/api/v2/me/home*', async (route) => {
    state.homeReads += 1;
    if (state.failing) return await route.fulfill({ status: 400 });
    const response = await route.fetch();
    const home = await response.json();
    home.basis.roundSummaryBuildId = state.buildId;
    home.thisMonth.figures.won += 1;
    await route.fulfill({ response, json: home });
  });
  return state;
}

/** 켜 둔 홈에 들어올 다음 답을 시험이 고쳐 둔다. `arrive`를 부를 때마다 build가 하나 늘고 화면이 그 답을 읽는다. */
export async function watchAnswers(page: Page) {
  let buildId = 40;
  let home = (answer: MyHomeV2Response) => answer;
  let ranking = (answer: MyWinnerRankingV1Response) => answer;
  await answerStatus(page, () => String(buildId));
  await page.route('**/api/v2/me/home*', async (route) => {
    const response = await route.fetch();
    const answer = home(await response.json());
    const basis = { ...answer.basis, roundSummaryBuildId: String(buildId) };
    await route.fulfill({ response, json: { ...answer, basis } });
  });
  await page.route('**/api/v1/me/winner-ranking*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: ranking(await response.json()) });
  });
  return {
    async arrive(next: { home?: typeof home; ranking?: typeof ranking } = {}): Promise<void> {
      home = next.home ?? home;
      ranking = next.ranking ?? ranking;
      buildId += 1;
      const read = page.waitForResponse('**/api/v2/me/home*');
      await lookAgain(page);
      await read;
    }
  };
}

/** 이번 달 낙찰이 `more`건 늘어난 답이다. */
export const moreWon =
  (more: number) =>
  (home: MyHomeV2Response): MyHomeV2Response => {
    if (home.thisMonth.kind !== 'rows') throw new Error('이번 달 숫자가 없다');
    const { figures } = home.thisMonth;
    return {
      ...home,
      thisMonth: {
        ...home.thisMonth,
        figures: { ...figures, entered: figures.entered + more, won: figures.won + more }
      }
    };
  };

async function answerStatus(page: Page, buildId: () => string): Promise<void> {
  let statusReads = 0;
  await page.route('**/api/v1/intake/status*', async (route) => {
    const response = await route.fetch();
    const status = await response.json();
    const visible = { ...status.visible, roundSummaryBuildId: buildId() };
    // 실제 표지는 읽을 때마다 읽은 시각이 다르다.
    statusReads += 1;
    const asOf = new Date(Date.parse(status.asOf) + statusReads * 1_000)
      .toISOString()
      .replace('.000Z', 'Z');
    await route.fulfill({ response, json: { ...status, visible, asOf } });
  });
}

/** 탭으로 돌아온 것처럼 해 수집 표지를 바로 다시 읽게 한다. */
export async function lookAgain(page: Page): Promise<void> {
  const status = page.waitForResponse('**/api/v1/intake/status*');
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
  );
  await status;
}

/**
 * 창을 가리거나 다시 보인 것으로 만든다. 화면은 `hidden`을, TanStack Query는 `visibilityState`를 본다. 다시 보이면 화면이 수집 표지를 바로 읽으므로 그
 * 답까지 기다린다.
 */
export async function hideTab(page: Page, hidden: boolean): Promise<void> {
  const status = hidden ? null : page.waitForResponse('**/api/v1/intake/status*');
  await page.evaluate((isHidden) => {
    const states = { hidden: isHidden, visibilityState: isHidden ? 'hidden' : 'visible' };
    for (const [name, value] of Object.entries(states))
      Object.defineProperty(document, name, { configurable: true, value });
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  }, hidden);
  await status;
}
