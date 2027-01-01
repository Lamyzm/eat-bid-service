/**
 * @module 책임: 켜 둔 홈의 `오늘 넣을 공고` 칸이 새 답을 기다리는 동안 앞 모습을 지키고, 다 모인 뒤 한 번에 바뀌는지를 실제 브라우저에서 확인한다. 이 칸은 요약, 목록,
 * 공고마다의 값 상태를 따로 읽으므로 하나씩 그리면 칸이 뼈대로 돌아가거나 다른 답끼리 섞인다(#1546).
 */
import {
  myNoticeValuesV1Operations,
  myNoticeValueStatesV1Operations
} from '@eatbid/contracts/api/v1/me';
import { expect, test, type Page } from '@playwright/test';

import { noticeArrives, stopRewriting } from './support/home/home-intake';
import { looksDuring } from './support/home/home-motion';
import { frame, openHome, pickBusiness } from './support/home/home-page';
import { fetchRoute } from './support/fetch-route';

const COUNT = '[data-tile="clock"] [data-slot="day-head"] [data-slot="tile-number"]';
const SKELETON = '[data-tile="clock"] [data-slot="skeleton"]';

test.use({ viewport: { width: 1366, height: 768 } });

test.afterEach(stopRewriting);

const countOf = async (page: Page) =>
  Number.parseInt((await page.locator(COUNT).innerText()).replace(/\D/g, ''), 10);

/** `act`를 하는 동안 칸이 한 번이라도 뼈대를 보였는가다. */
async function showsSkeleton(page: Page, act: () => Promise<unknown>): Promise<boolean> {
  const seen = await looksDuring(page, { 뼈대: { selector: SKELETON, read: 'opacity' } }, act);
  return seen.뼈대 > 0;
}

test('새 공고만 들어와도 오늘 넣을 공고가 늘고, 기다리는 동안 칸은 뼈대로 돌아가지 않는다', async ({
  page
}) => {
  await openHome(page, { account: '10-usual' });
  const before = await countOf(page);
  const hasSkeleton = await showsSkeleton(page, async () => {
    await noticeArrives(page);
    await expect.poll(() => countOf(page)).toBe(before + 1);
  });
  expect(hasSkeleton).toBe(false);
});

test('새 공고의 목록만 못 읽으면 앞 수를 그대로 두고, 수집 표지를 다시 읽을 때 목록을 이어 읽는다', async ({
  page
}) => {
  await page.clock.install();
  const firstMark = page.waitForResponse('**/api/v1/intake/status*');
  await openHome(page, { account: '10-usual' });
  await firstMark;
  /** 화면을 그대로 둔 채 다음 수집 표지까지 지난다. 탭으로 돌아오면 실패한 목록은 표지와 상관없이 다시 읽혀 이 시험이 보려는 것이 가려진다. */
  const readMarks = async () => {
    const mark = page.waitForResponse('**/api/v1/intake/status*');
    await page.clock.fastForward('00:31');
    await mark;
  };
  const before = await countOf(page);
  const failed = page.waitForResponse((response) => response.status() === 400);
  const recover = await noticeArrives(page, { listFails: true, readMarks });
  await failed;
  expect(await countOf(page)).toBe(before);
  recover();
  await readMarks();
  await expect.poll(() => countOf(page)).toBe(before + 1);
});

test('시계를 펼친 채 사업장을 바꾸면 값은 새 사업장의 판이 다 모인 뒤에만 묻는다', async ({
  page
}) => {
  await openHome(page, { account: '10-usual', search: '?open=clock' });
  const { listMyNoticeValueStates } = myNoticeValueStatesV1Operations;
  const { getMyNoticeValues } = myNoticeValuesV1Operations;
  let isWhole = false;
  const askedWhen: boolean[] = [];
  page.on('request', (request) => {
    const { pathname, searchParams } = new URL(request.url());
    // 사업장을 싣지 않은 물음은 바꾸기 전의 `전체`가 자기 공고로 묻는 것이다.
    if (pathname === getMyNoticeValues.openApiPath && searchParams.has('businessId'))
      askedWhen.push(isWhole);
  });
  await page.route(`**${listMyNoticeValueStates.openApiPath}*`, async (route) => {
    const response = await fetchRoute(route);
    await new Promise((resolve) => setTimeout(resolve, 500));
    isWhole = true;
    await route.fulfill({ response });
  });
  await pickBusiness(page, '온누리미트');
  await expect.poll(() => askedWhen.length).toBeGreaterThan(0);
  expect(askedWhen).not.toContain(false);
});

test('사업장을 바꾸는 동안에도 칸은 앞 모습을 지키고 뼈대로 돌아가지 않는다', async ({ page }) => {
  await openHome(page, { account: '10-usual' });
  const line = frame(page, 'clock').locator('[data-slot="day-head"]');
  const before = await line.innerText();
  const hasSkeleton = await showsSkeleton(page, async () => {
    await pickBusiness(page, '온누리미트');
    await expect(line).not.toHaveText(before);
  });
  expect(hasSkeleton).toBe(false);
});
