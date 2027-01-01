/**
 * @module 책임: 결과 수집이 늦어 못 읽은 건수(`–`)와 읽은 건수가 서로 바뀔 때, 켜 둔 홈의 숫자가 구르거나 `0건`을 거치거나 화면을 밀지 않는지를 실제
 * 브라우저에서 확인한다(#1289, #1331).
 */
import { expect, test } from '@playwright/test';

import type { IntakeRegionsV1Response } from '@eatbid/contracts/api/v1/intake';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { stopRewriting, watchAnswers } from './support/home/home-intake';
import { looksDuring, watchShifts } from './support/home/home-motion';
import { frame, openHome, sheet, pressTile } from './support/home/home-page';
import { COLLECTED_THROUGH, USUAL_THROUGH } from './support/national/scene';

const ACCOUNT = '10-off';
/** 시계 칸의 큰 수 옆에서, 들어온 결과를 어디까지 읽었는지 말하는 글이다. */
const CLOCK_NOTE = '[data-tile="clock"] [data-slot="day-note"]';
const NUMBERS = {
  '이번 달 낙찰': '[data-tile="results"] [data-slot="tile-number"]',
  전국: '[data-tile="national"] [data-slot="national-counts"]'
} as const;
/** `모두`는 읽은 공고만큼은 세므로 숫자끼리 굴러 바뀐다. `결과`만 본다. */
const OPENED_NUMBERS = {
  ...NUMBERS,
  전국: '[data-slot="news-picker"] button:nth-child(3)'
} as const;
const ROLLING = ':is(number-flow-react, [data-slot="flow-step"], [data-digit])';
/**
 * 글의 길이를 따라 자리가 정해지는 다섯이다. 머리에는 `수집 늦음`이 찾기 칸 왼쪽에 서고, 소식 단추는 건수의 자릿수를 따라 넓어지며, 이번 달 칸의 설명 글은 큰
 * 수 바로 옆에, `새 결과` 표지는 그 글 바로 뒤에 선다. 시계의 한마디는 큰 수의 아래 끝에 맞춰 서서 줄 수가 달라지면 첫 줄이 옮겨진다. 글이 다른 문장으로 바뀔 때만
 * 그렇고, 칸과 제목이 제자리인지는 `STAYING`이 본다.
 */
const FOLLOWS_TEXT =
  ':is([data-slot="workspace-header-inner"] > div, [data-slot="news-picker"], [data-slot="results-head"] > *, [data-slot="new-badge"], [data-slot="day-note"])';
/** 숫자가 바뀌는 동안 제자리에 있어야 하는 것들이다. */
const STAYING = {
  칸: { selector: '[data-slot="board-tile"]', read: 'box' },
  '칸 제목': { selector: '[data-slot="tile-title"]', read: 'box' },
  '머리의 찾기 칸': { selector: '[data-slot="workspace-search"]', read: 'box' }
} as const;

test.use({ viewport: { width: 1366, height: 768 } });

test.afterEach(stopRewriting);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

/** 결과 수집이 어제 멈춰 오늘 결과를 하나도 읽지 못한 답이다. */
const UNREAD = {
  late: true,
  resultsThrough: COLLECTED_THROUGH.stalled!,
  home: (home: MyHomeV2Response): MyHomeV2Response => {
    if (home.thisMonth.kind !== 'rows' || home.openingDay.kind !== 'rows')
      throw new Error('이번 달과 오늘의 숫자가 없다');
    const { auctionCount, rows } = home.openingDay;
    return {
      ...home,
      openingDay: {
        ...home.openingDay,
        resulted: 0,
        rosterPending: auctionCount,
        rows: rows.map((row) => ({
          ...row,
          state: { kind: 'before-opening', submitted: null, listedBidCount: null }
        }))
      },
      closingToday: home.closingToday?.map((row) => ({
        ...row,
        state: { kind: 'before-opening', submitted: null, listedBidCount: null }
      })),
      thisMonth: { kind: 'empty', month: home.month }
    };
  },
  regions: (answer: IntakeRegionsV1Response): IntakeRegionsV1Response => ({
    ...answer,
    totals: { ...answer.totals, results: 0 }
  })
} as const;
const READ = {
  late: false,
  resultsThrough: USUAL_THROUGH,
  home: (home: MyHomeV2Response) => home,
  regions: (answer: IntakeRegionsV1Response) => answer
} as const;

for (const [where, search, numbers] of [
  ['접힌 홈', '', NUMBERS],
  ['펼친 전국 현황판', '?open=national', OPENED_NUMBERS]
] as const)
  test(`${where}에서 못 읽은 건수(–)와 읽은 건수는 구르지 않고 곧바로 바뀌고 화면은 밀리지 않는다`, async ({
    page
  }) => {
    const answers = await watchAnswers(page);
    await openHome(page, { account: ACCOUNT, search });
    // 들어올 때의 첫 굴림이 다 서고 보통 글자가 될 때까지 기다린다.
    await expect(page.locator(ROLLING)).toHaveCount(0);
    const places = Object.values(numbers).map((place) => page.locator(place));
    const texts = () => Promise.all(places.map((place) => place.textContent()));
    const probes = Object.fromEntries(
      Object.entries(numbers).map(([name, selector]) => [name, { selector, read: 'text' }])
    );
    const rolling = Object.values(numbers)
      .map((place) => `${place} ${ROLLING}`)
      .join();
    const before = await texts();
    const shifted = await watchShifts(page, FOLLOWS_TEXT);
    for (const [answer, after] of [
      [UNREAD, null],
      [READ, before]
    ] as const) {
      const seen = await looksDuring(
        page,
        { ...probes, ...STAYING, 구름: { selector: rolling, read: 'opacity' } },
        () => answers.arrive(answer)
      );
      if (after === null) for (const place of places) await expect(place).toContainText('–');
      else expect(await texts()).toEqual(after);
      expect(seen).toEqual({
        // 앞 글과 뒤 글 둘뿐이다. 셋이면 `0건`을 거쳤다.
        '이번 달 낙찰': 2,
        전국: 2,
        칸: 1,
        '칸 제목': 1,
        '머리의 찾기 칸': 1,
        구름: 0
      });
    }
    expect(await shifted()).toBe(0);
  });

test('읽었던 0건도 수집이 늦어지면 새 건수를 못 읽는 동안 –로 바뀐다', async ({ page }) => {
  const answers = await watchAnswers(page);
  await openHome(page, { account: ACCOUNT });
  const number = page.locator(NUMBERS['이번 달 낙찰']);
  const noResults = { ...UNREAD, resultsThrough: USUAL_THROUGH };
  await answers.arrive({ ...noResults, late: false });
  await expect(number).toContainText('0건');
  await page.route('**/api/v2/me/home*', (route) => route.fulfill({ status: 400 }));
  await answers.arrive(noResults);
  await expect(number).toContainText('–');
});

test('수집이 다시 돌고 새 건수를 읽는 동안에는 칸을 여닫아도 0건이나 공고가 없다고 하지 않는다', async ({
  page
}) => {
  const answers = await watchAnswers(page);
  await openHome(page, { account: ACCOUNT });
  const number = page.locator(NUMBERS['이번 달 낙찰']);
  const read = (await number.textContent()) ?? '';
  await answers.arrive(UNREAD);
  await expect(number).toContainText('–');

  const slowAnswer = Promise.withResolvers<void>();
  await page.route('**/api/v2/me/home*', async (route) => {
    await slowAnswer.promise;
    await route.fallback();
  });
  const asked = page.waitForRequest('**/api/v2/me/home*');
  const arrived = answers.arrive(READ);
  await asked;
  await pressTile(page, 'results');
  // 펼친 내용의 코드를 여기서 처음 받는다. 바쁜 개발 서버는 이것을 내주는 데만 10초가 걸린다.
  await expect(sheet(page)).toContainText('들어온 결과가 아직 없어요', { timeout: 20_000 });
  await page.keyboard.press('Escape');
  await expect(number).toContainText('–');
  // 방금 수집한 시각을 읽지 못한 건수 곁에 쓰지 않는다.
  await expect(page.locator(CLOCK_NOTE)).toHaveText('결과 마지막 수집 어제 18:30');
  slowAnswer.resolve();
  await arrived;
  await expect(number).toHaveText(read);
  await expect(frame(page, 'clock')).not.toContainText('마지막 수집');
});
