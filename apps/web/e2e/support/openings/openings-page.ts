/** 전국 개찰(`/openings`, #1453) 시험이 함께 쓰는 화면 손잡이다. 자료는 새 홈과 같은 계정(`fixture-home-`)이 받고, 날은 `openingDayAt`이 고른다. */
import { expect, type Page } from '@playwright/test';

import { lookAgain, rewriteMarks } from '../home/home-intake';
import { signInHome } from '../home/home-page';
import { hydrated } from '../hydrated';
import { openingDayAt, type OPENING_DAYS } from './notices';
import { fetchRoute } from '../fetch-route';

export type OpeningDayName = keyof typeof OPENING_DAYS;

/** 떠난 화면도 숨은 채 남으므로 보이는 것만 잡는다. */
export const stage = (page: Page) =>
  page.locator('[data-slot="day-stage"]').filter({ visible: true });
export const canvas = (page: Page) => stage(page).locator('canvas');
export const table = (page: Page) => stage(page).locator('[data-slot="day-table"]');
export const rows = (page: Page) => table(page).locator('[data-auction]');
export const slider = (page: Page) => stage(page).getByRole('slider');
/** 고른 공고를 낭독기가 읽는 글이다. */
export const spoken = async (page: Page): Promise<string> =>
  (await slider(page).getAttribute('aria-valuetext')) ?? '';
export const choice = (page: Page, group: string, name: string | RegExp) =>
  page.getByRole('group', { name: group }).getByRole('button', { name });

export const headingOf = (name: OpeningDayName) => {
  const [, month, day] = openingDayAt(name).split('-').map(Number);
  return `${month}월 ${day}일 개찰`;
};

export function addressOf(
  day: OpeningDayName | null,
  search: Readonly<Record<string, string>> = {}
): string {
  const query = new URLSearchParams({
    ...(day === null ? {} : { day: openingDayAt(day) }),
    ...search
  });
  return `/openings?${query}`;
}

export async function openOpenings(
  page: Page,
  day: OpeningDayName | null,
  {
    account = '10',
    ...search
  }: {
    readonly account?: string;
    readonly area?: string;
    readonly who?: 'mine';
    readonly sort?: 'bidders';
    readonly view?: 'picture' | 'table';
  } = {}
): Promise<void> {
  await signInHome(page, account);
  await page.goto(addressOf(day, search));
  await openingsReady(page);
}

/** 고른 날을 다 받고 그림의 움직임이 끝날 때까지 기다린다. */
export async function openingsReady(page: Page): Promise<void> {
  await expect(stage(page)).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 });
  await hydrated(stage(page));
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await drawnStill(page);
}

/** 그림은 요소가 아니라 canvas라, 몇 장을 줄여 견주어 다 그려졌는지 안다. 첫 장을 그리기 전에도 가만히 있으므로 빈 그림은 치지 않는다. */
export async function drawnStill(page: Page): Promise<void> {
  if (!(await canvas(page).isVisible())) return;
  await canvas(page).evaluate(
    (picture) =>
      new Promise<void>((resolve) => {
        const STILL_FRAMES = 6;
        const small = Object.assign(document.createElement('canvas'), { width: 160, height: 48 });
        const context = small.getContext('2d', { willReadFrequently: true })!;
        let last = '';
        let still = 0;
        const look = () => {
          context.clearRect(0, 0, small.width, small.height);
          context.drawImage(picture as HTMLCanvasElement, 0, 0, small.width, small.height);
          const pixels = context.getImageData(0, 0, small.width, small.height).data;
          const now = pixels.join();
          const settled = pixels.some(Boolean) && !picture.hasAttribute('data-moving');
          still = settled && now === last ? still + 1 : 0;
          last = now;
          if (still >= STILL_FRAMES) resolve();
          else requestAnimationFrame(look);
        };
        look();
      })
  );
}

/** 하루 본문을 읽는 요청이다. 목록(`/opening-days`)은 잡지 않는다. */
const DAY_BODIES = /\/api\/v1\/opening-days\/\d{4}-\d{2}-\d{2}/;

/** 하루 본문을 놓아줄 때까지 붙들어 둔다. */
export async function holdDays(page: Page): Promise<() => Promise<void>> {
  const { promise: held, resolve: release } = Promise.withResolvers<void>();
  await page.route(DAY_BODIES, async (route) => {
    await held;
    await route.continue();
  });
  return async () => {
    release();
    await openingsReady(page);
  };
}

/** 하루 본문을 다시 묻지 않는 실패로 답한다. 돌려준 함수를 부르면 그 뒤로는 답이 온다. */
export async function failDays(page: Page): Promise<() => Promise<void>> {
  await page.route(DAY_BODIES, (route) => route.fulfill({ status: 400 }));
  return () => page.unroute(DAY_BODIES);
}

/** 오늘의 결과가 `more`건 늘어난 목록과, 그것을 알리는 수집 표지다. 부른 뒤에야 바뀐다. */
export async function resultsComing(page: Page, more: number): Promise<() => Promise<void>> {
  let arrived = false;
  await page.route(/\/api\/v1\/opening-days(\?|$)/, async (route) => {
    const response = await fetchRoute(route);
    const list = await response.json();
    const today = list.days.find(({ day }: { day: string }) => day === openingDayAt('today'));
    if (arrived) today.awardedCount += more;
    await route.fulfill({ response, json: list });
  });
  await rewriteMarks(page, (marks) =>
    arrived ? { ...marks, visible: { ...marks.visible, roundSummaryBuildId: '9001' } } : marks
  );
  return async () => {
    arrived = true;
    await lookAgain(page);
  };
}
