/** 홈을 보는 동안 새 결과가 들어오는 일을 시험이 만든다. 수집 표지와 홈 응답을 가로채 같은 build와 같은 결과 수집을 가리키게 한다. */
import type { IntakeStatusV1Response } from '@eatbid/contracts/api/v1/intake';
import { expect, test, type Page } from '@playwright/test';

import { NATIONAL_ARRIVAL_PATH } from '../cache-observability';
import { USUAL_THROUGH } from '../national/scene';

/**
 * 수집 표지와 홈 응답이 가리키는 build와, 담은 마지막 결과 수집의 시각을 시험이 정한다. 홈은 앞 응답보다 낙찰을 한 건 더 세고, `failing`이면 다시 묻지 않는 실패를
 * 답한다.
 */
export async function watchBuild(page: Page) {
  const state = { buildId: '40', resultsThrough: USUAL_THROUGH, homeReads: 0, failing: false };
  let statusReads = 0;
  await page.route('**/api/v1/intake/status*', async (route) => {
    const response = await route.fetch();
    const status = await response.json();
    const { buildId, resultsThrough } = state;
    const visible = { ...status.visible, roundSummaryBuildId: buildId, resultsThrough };
    // 실제 표지는 읽을 때마다 읽은 시각이 다르다.
    statusReads += 1;
    const asOf = new Date(Date.parse(status.asOf) + statusReads * 1_000)
      .toISOString()
      .replace('.000Z', 'Z');
    await route.fulfill({ response, json: { ...status, visible, asOf } });
  });
  await page.route('**/api/v2/me/home*', async (route) => {
    state.homeReads += 1;
    if (state.failing) return await route.fulfill({ status: 400 });
    const response = await route.fetch();
    const home = await response.json();
    home.basis.roundSummaryBuildId = state.buildId;
    home.basis.collected.resultsThrough = state.resultsThrough;
    home.thisMonth.figures.won += 1;
    await route.fulfill({ response, json: home });
  });
  return state;
}

/** 이 뒤로 읽는 수집 표지를 바꿔 답한다. */
export async function rewriteMarks(
  page: Page,
  change: (marks: IntakeStatusV1Response) => IntakeStatusV1Response
): Promise<void> {
  await page.route('**/api/v1/intake/status*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: change(await response.json()) });
  });
}

/**
 * 시험이 끝나면 답을 바꿔 쓰던 처리를 끊는다. 홈은 열려 있는 동안 수집 표지를 되풀이해 읽으므로, 끊지 않으면 처리 중이던 요청이 닫힌 응답을 읽어
 * 다 지나간 시험을 실패로 만든다.
 */
export async function stopRewriting({ page }: { readonly page: Page }): Promise<void> {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
}

/** 로그인한 계정에 전국 결과 세 건이 새로 들어오게 하고, 수집 표지를 바로 다시 읽게 한다. */
export async function resultsArrive(page: Page): Promise<void> {
  const { fixtureOrigin } = test.info().config.metadata;
  await expect(await page.request.post(`${fixtureOrigin}${NATIONAL_ARRIVAL_PATH}`)).toBeOK();
  await lookAgain(page);
}

/** 탭으로 돌아온 것처럼 해 수집 표지를 바로 다시 읽게 한다. */
export async function lookAgain(page: Page): Promise<void> {
  const status = page.waitForResponse('**/api/v1/intake/status*');
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
  );
  await status;
}
