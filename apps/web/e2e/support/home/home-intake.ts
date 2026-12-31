/** 홈을 보는 동안 새 결과가 들어오는 일을 시험이 만든다. 수집 표지와 홈 응답을 가로채 같은 build와 같은 결과 수집을 가리키게 한다. */
import { expect, test, type Page } from '@playwright/test';

import type {
  IntakeRegionsV1Response,
  IntakeStatusV1Response
} from '@eatbid/contracts/api/v1/intake';
import {
  auctionV1Operations,
  type OpenAuctionListV1Response,
  type OpenAuctionSummaryV1Response
} from '@eatbid/contracts/api/v1/auctions';
import type { MyWinnerRankingV1Response } from '@eatbid/contracts/api/v1/me';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { NATIONAL_ARRIVAL_PATH } from '../cache-observability';
import { USUAL_THROUGH } from '../national/scene';
import { HOME_NOTICE_BUILD, HOME_TODAY } from './source';
import { fetchRoute } from '../fetch-route';

/**
 * 수집 표지와 홈 응답이 가리키는 build와, 담은 마지막 결과 수집의 시각을 시험이 정한다. 홈은 앞 응답보다 낙찰을 한 건 더 세고, `failing`이면 다시 묻지 않는 실패를
 * 답한다.
 */
export async function watchBuild(page: Page) {
  const state = { buildId: '40', resultsThrough: USUAL_THROUGH, homeReads: 0, failing: false };
  await answerStatus(page, ({ visible }) => ({
    visible: {
      ...visible,
      roundSummaryBuildId: state.buildId,
      resultsThrough: state.resultsThrough
    }
  }));
  await page.route('**/api/v2/me/home*', async (route) => {
    state.homeReads += 1;
    if (state.failing) return await route.fulfill({ status: 400 });
    const response = await fetchRoute(route);
    const home = await response.json();
    home.basis.roundSummaryBuildId = state.buildId;
    home.basis.collected.resultsThrough = state.resultsThrough;
    home.thisMonth.figures.won += 1;
    await route.fulfill({ response, json: home });
  });
  return state;
}

interface Answers {
  readonly home: (answer: MyHomeV2Response) => MyHomeV2Response;
  readonly ranking: (answer: MyWinnerRankingV1Response) => MyWinnerRankingV1Response;
  readonly regions: (answer: IntakeRegionsV1Response) => IntakeRegionsV1Response;
  /** 결과 수집이 늦은가다. */
  readonly late: boolean;
  /** 표지와 건수가 함께 담은 마지막 결과 수집의 시각이다. */
  readonly resultsThrough: string;
}

/** 켜 둔 홈에 들어올 다음 답을 시험이 고쳐 둔다. `arrive`를 부를 때마다 build가 하나 늘고 화면이 그 답을 읽는다. */
export async function watchAnswers(page: Page) {
  let buildId = 40;
  let answers: Answers = {
    home: (answer) => answer,
    ranking: (answer) => answer,
    regions: (answer) => answer,
    late: false,
    resultsThrough: USUAL_THROUGH
  };
  await answerStatus(page, ({ visible, results }) => ({
    visible: {
      ...visible,
      roundSummaryBuildId: String(buildId),
      resultsThrough: answers.resultsThrough
    },
    results: answers.late ? { ...results, state: 'late' } : results
  }));
  await page.route('**/api/v2/me/home*', async (route) => {
    const response = await fetchRoute(route);
    const answer = answers.home(await response.json());
    const collected = { ...answer.basis.collected!, resultsThrough: answers.resultsThrough };
    const basis = { ...answer.basis, roundSummaryBuildId: String(buildId), collected };
    await route.fulfill({ response, json: { ...answer, basis } });
  });
  await page.route('**/api/v1/me/winner-ranking*', async (route) => {
    const response = await fetchRoute(route);
    await route.fulfill({ response, json: answers.ranking(await response.json()) });
  });
  await page.route('**/api/v1/intake/regions*', async (route) => {
    const response = await fetchRoute(route);
    const answer = answers.regions(await response.json());
    const { lineage } = answer.meta;
    const results = { ...lineage.results, buildId: String(buildId) };
    const collected = { ...answer.meta.collected!, resultsThrough: answers.resultsThrough };
    const meta = { ...answer.meta, lineage: { ...lineage, results }, collected };
    await route.fulfill({ response, json: { ...answer, meta } });
  });
  return {
    async arrive(next: Partial<Answers> = {}): Promise<void> {
      answers = { ...answers, ...next };
      buildId += 1;
      const read = page.waitForResponse('**/api/v2/me/home*');
      await lookAgain(page);
      await read;
    }
  };
}

/**
 * 결과는 그대로인데 오늘 마감하는 새 공고 한 건이 들어온다. 수집 표지, 공고 요약, 공고 목록이 같은 새 공고 build를 답한다. `listFails`면 돌려준 함수를 부를 때까지 목록만 다시
 * 묻지 않는 실패를 답한다. `readMarks`는 화면이 수집 표지를 다시 읽게 하는 방법이다.
 */
export async function noticeArrives(
  page: Page,
  {
    listFails = false,
    readMarks = () => lookAgain(page)
  }: { readonly listFails?: boolean; readonly readMarks?: () => Promise<void> } = {}
): Promise<() => void> {
  const { listOpen, summarizeOpen } = auctionV1Operations;
  const buildId = String(Number(HOME_NOTICE_BUILD) + 1);
  let isFailing = listFails;
  await answerStatus(page, ({ visible }) => ({
    visible: { ...visible, openAuctionBuildId: buildId }
  }));
  await page.route(`**${summarizeOpen.openApiPath}*`, async (route) => {
    const response = await fetchRoute(route);
    const summary = (await response.json()) as OpenAuctionSummaryV1Response;
    const build = { ...summary.meta.openAuctionSnapshotBuild, buildId };
    const meta = { ...summary.meta, openAuctionSnapshotBuild: build };
    await route.fulfill({ response, json: { ...summary, meta } });
  });
  await page.route(
    ({ pathname, searchParams }) =>
      pathname === listOpen.openApiPath && searchParams.get('closesOn') === HOME_TODAY,
    async (route) => {
      if (isFailing) return await route.fulfill({ status: 400 });
      const response = await fetchRoute(route);
      const list = (await response.json()) as OpenAuctionListV1Response;
      const [first] = list.auctions;
      if (first === undefined) throw new Error('오늘 마감하는 공고가 없다');
      const added = { ...first, auctionAttemptId: '999001' };
      const build = { ...list.meta.openAuctionSnapshotBuild, buildId };
      const meta = { ...list.meta, openAuctionSnapshotBuild: build };
      const auctions = [...list.auctions, added];
      await route.fulfill({ response, json: { ...list, meta, auctions } });
    }
  );
  await readMarks();
  return () => {
    isFailing = false;
  };
}

/** 이번 달 낙찰이 `more`건 늘어난 답이다. 늘어난 것은 모두 이번 달의 마지막 개찰일에 든다. */
export const moreWon =
  (more: number) =>
  (home: MyHomeV2Response): MyHomeV2Response => {
    if (home.thisMonth.kind !== 'rows') throw new Error('이번 달 숫자가 없다');
    const { figures, days } = home.thisMonth;
    const last = days.findLastIndex((day) => day.figures.entered > 0);
    if (last < 0) throw new Error('이번 달에 개찰한 날이 없다');
    const grown = (counts: typeof figures) => ({
      ...counts,
      entered: counts.entered + more,
      won: counts.won + more
    });
    return {
      ...home,
      thisMonth: {
        ...home.thisMonth,
        figures: grown(figures),
        days: days.map((day, index) =>
          index === last ? { ...day, figures: grown(day.figures) } : day
        )
      }
    };
  };

/** 수집 표지에서 `next`가 준 것만 바꿔 답한다. */
async function answerStatus(
  page: Page,
  next: (status: IntakeStatusV1Response) => Partial<IntakeStatusV1Response>
): Promise<void> {
  let reads = 0;
  await rewriteMarks(page, (status) => {
    // 실제 표지는 읽을 때마다 읽은 시각이 다르다.
    reads += 1;
    const asOf = new Date(Date.parse(status.asOf) + reads * 1_000)
      .toISOString()
      .replace('.000Z', 'Z');
    return { ...status, ...next(status), asOf };
  });
}

/** 이 뒤로 읽는 수집 표지를 바꿔 답한다. */
export async function rewriteMarks(
  page: Page,
  change: (marks: IntakeStatusV1Response) => IntakeStatusV1Response
): Promise<void> {
  await page.route('**/api/v1/intake/status*', async (route) => {
    const response = await fetchRoute(route);
    await route.fulfill({ response, json: change(await response.json()) });
  });
}

/** 이 뒤로 읽는 홈과 전국의 건수가 이 시각까지의 결과를 담게 한다. 표지만 앞서면 화면은 새 건수를 계속 기다린다. */
export async function countThrough(page: Page, resultsThrough: string): Promise<void> {
  await page.route('**/api/v2/me/home*', async (route) => {
    const response = await fetchRoute(route);
    const home = await response.json();
    home.basis.collected.resultsThrough = resultsThrough;
    await route.fulfill({ response, json: home });
  });
  await page.route('**/api/v1/intake/regions*', async (route) => {
    const response = await fetchRoute(route);
    const regions = await response.json();
    regions.meta.collected.resultsThrough = resultsThrough;
    await route.fulfill({ response, json: regions });
  });
}

/**
 * 시험이 끝나면 답을 바꿔 쓰던 처리를 끊는다. 홈은 열려 있는 동안 수집 표지를 되풀이해 읽으므로, 끊지 않으면 처리 중이던 요청이 닫힌 응답을 읽어
 * 다 지나간 시험을 실패로 만든다.
 */
export async function stopRewriting({ page }: { readonly page: Page }): Promise<void> {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
}

/** 로그인한 계정에 전국 결과 세 건이 새로 들어온다. 화면은 수집 표지를 다음에 읽을 때 안다. */
export async function addResults(page: Page): Promise<void> {
  const { fixtureOrigin } = test.info().config.metadata;
  await expect(await page.request.post(`${fixtureOrigin}${NATIONAL_ARRIVAL_PATH}`)).toBeOK();
}

/** 전국 결과 세 건이 새로 들어오게 하고, 수집 표지를 바로 다시 읽게 한다. */
export async function resultsArrive(page: Page): Promise<void> {
  await addResults(page);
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
