/**
 * @module 책임: 심화 분석 오늘 수집(A4, #929)을 띄워 폭마다 화면 공통 검사(콘솔 오류 0·초록 0·32 숫자 하나·가로 넘침 0)를 보고, 수집 상태
 * 셋(보통·수집 중·늦음)의 머리 글, 회차 들어옴·맨 위로 대기·흔들림 0(CLS), `이 회차 N건` 펼치기, 시도 거름, 심화 분석 첫 탭 자리와 칸 끝
 * 무한 스크롤(이어 붙기·끝 표시·맨 위로·단추 길)이 사용자 눈에 맞게 움직이는지 본다.
 *
 * 첫 읽기는 RSC가 fixture 서버에서 받고, 수집 표지와 표지 시점 첫 쪽은 브라우저가 읽는다. 들어옴은 브라우저 요청을 `page.route`로 바꿔
 * build와 마지막 발행 회차를 올리고 시계를 30초 앞당겨 다음 표지 읽기를 부른다.
 */
import {
  intakeTodayV1Operations,
  intakeV1Operations,
  type IntakeStatusV1Response
} from '@eatbid/contracts/api/v1/intake';
import { expect, test, type Locator, type Page } from '@playwright/test';

import {
  longDayNoticeRows,
  NOTICE_ROWS,
  NOTICE_RUNS,
  noticeRow,
  todayResponse
} from '../src/app/(workspace)/analysis/(tabs)/__fixtures__/today-intake';
import {
  collectConsoleErrors,
  expectNoComputedGreen,
  expectOneAnswerNumber
} from './support/screen-checks';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}10`) });

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
});

const SHOTS = 'test-results/today-intake';
const START = new Date('2026-12-11T01:40:00Z');
const NEW_RUN = '00000001-0000-4000-8000-000000000099';
const ARRIVED_AT = '2026-12-11T01:40:50Z';

type Lane = IntakeStatusV1Response['notices'];
const FRESH: Lane = { state: 'fresh', lastPublishedAt: '2026-12-11T01:30:40Z', runningSince: null };
const COLLECTING: Lane = {
  state: 'collecting',
  lastPublishedAt: '2026-12-11T01:30:40Z',
  runningSince: '2026-12-11T01:40:00Z'
};
const LATE: Lane = { state: 'late', lastPublishedAt: '2026-12-10T23:40:00Z', runningSince: null };

function statusOf(lane: Lane, build = '41', asOf = '2026-12-11T01:40:00Z'): IntakeStatusV1Response {
  return {
    notices: lane,
    results: lane.state === 'collecting' ? FRESH : lane,
    visible: { openAuctionBuildId: build, roundSummaryBuildId: '12' },
    asOf
  };
}

/** 수집 표지를 화면이 읽을 때마다 `current()`로 답한다. 시험이 상태를 바꾸면 다음 읽기부터 그 상태다. */
async function serveStatus(page: Page, current: () => IntakeStatusV1Response) {
  await page.route(`**${intakeV1Operations.getIntakeStatus.openApiPath}`, (route) =>
    route.fulfill({ json: current() })
  );
}

const notices = (page: Page) => page.getByRole('list', { name: '새 공고' });
/** 줄 앞 기관 링크다. 링크 이름은 `기관 이름 + 공고 이름`(같은 기관 공고를 가르려고)이라 이름 머리로 찾는다. */
const school = (list: Locator, name: string) =>
  list.getByRole('link', { name: new RegExp(`^${name}( |$)`) });

async function openToday(page: Page, width: number, height = width <= 400 ? 860 : 900) {
  await page.setViewportSize({ width, height });
  await page.goto('/analysis/today');
  await expect(school(notices(page), '동천유치원')).toBeVisible();
}

/** 표지 읽기 주기(30초)를 시계로 앞당겨 `expected`가 보일 때까지 다음 읽기를 부른다. */
async function pollUntil(page: Page, expected: Locator) {
  await expect(async () => {
    await page.clock.fastForward('00:31');
    await expect(expected).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

/**
 * 새 공고 회차 하나가 끝나고 build가 올랐다고 꾸민다. 표지는 build 42·마지막 발행 10:40:40이 되고, 그 시점 첫 쪽(시도 거름 없음)은 새 회차
 * 줄 하나를 더 싣는다.
 */
async function publishRun(page: Page, setStatus: (status: IntakeStatusV1Response) => void) {
  // 화면이 첫 표지를 그린 뒤라야 그 build(41)가 비교 기준이다. 그 전에 바꾸면 오른 build를 처음 build로 삼아 들어옴이 없다.
  await expect(page.getByText('마지막 수집 9분 전').first()).toBeVisible();
  const arrived = noticeRow(
    { id: '7100', school: '김해대청초등학교', sido: '48', sigungu: '김해시', title: '1월 수산물' },
    NEW_RUN,
    1,
    ARRIVED_AT,
    '8450000'
  );
  await page.route(`**${intakeTodayV1Operations.listTodayIntake.openApiPath}?*`, async (route) => {
    const url = new URL(route.request().url());
    if (
      url.searchParams.get('kind') !== 'notices' ||
      url.searchParams.has('sido') ||
      url.searchParams.has('runId')
    )
      return route.fallback();
    return route.fulfill({
      json: todayResponse('notices', {
        rows: [arrived, ...NOTICE_ROWS],
        runs: [
          ...NOTICE_RUNS,
          {
            runId: NEW_RUN,
            kind: 'poll',
            startedAt: '2026-12-11T01:40:00Z',
            endedAt: '2026-12-11T01:40:40Z',
            count: 1
          }
        ],
        buildId: '42',
        asOf: ARRIVED_AT
      })
    });
  });
  setStatus(statusOf({ ...FRESH, lastPublishedAt: '2026-12-11T01:40:40Z' }, '42', ARRIVED_AT));
}

for (const width of [1366, 1920, 2560, 3840, 400, 375] as const) {
  test(`${width}폭에서 콘솔 오류·초록 없이 답 숫자 하나로 서고 옆으로 넘치지 않는다`, async ({
    page
  }) => {
    const console = collectConsoleErrors(page);
    await page.clock.install({ time: START });
    await serveStatus(page, () => statusOf(FRESH));
    await openToday(page, width);
    await expect(page.getByText('마지막 수집 9분 전').first()).toBeVisible();
    await page.waitForLoadState('networkidle');

    await expectNoComputedGreen(page);
    await expectOneAnswerNumber(page);
    // 낙찰 판정을 못 본 결과 줄은 결과 상태 정본 낱말로 그린다(렌더 글 확인).
    await expect(
      page.getByRole('list', { name: '개찰 결과' }).getByText('결과 모름', { exact: true })
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    ).toBeLessThanOrEqual(0);
    // 탭 줄에 오늘 수집이 서고 지금 탭이다.
    await expect(page.getByRole('link', { name: '오늘 수집' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await page.screenshot({
      path: `${SHOTS}/today-fresh-${width}.png`,
      fullPage: true,
      caret: 'initial'
    });
    expect(console.errors).toEqual([]);
  });
}

for (const [name, lane, text] of [
  ['collecting', COLLECTING, '수집 중 · 10:40 시작'],
  ['late', LATE, '수집 늦음']
] as const) {
  for (const width of [1366, 2560, 375] as const) {
    test(`${width}폭 수집 상태 ${name}에서 머리 띠가 상태 글을 낸다`, async ({ page }) => {
      await page.clock.install({ time: START });
      await serveStatus(page, () => statusOf(lane));
      await openToday(page, width);
      await expect(page.getByText(text).first()).toBeVisible();
      if (name === 'late')
        await expect(page.getByRole('link', { name: /eaT에서 확인/ }).first()).toBeVisible();
      await page.screenshot({
        path: `${SHOTS}/today-${name}-${width}.png`,
        fullPage: width !== 375
      });
    });
  }
}

for (const [width, height] of [
  [1366, 768],
  [1920, 1080]
] as const)
  test(`${width}×${height}에서 회차가 끝나 build가 오르면 새 줄이 맨 위에 끼고 머리가 건수를 말하며 흔들림이 0이다`, async ({
    page
  }) => {
    await page.clock.install({ time: START });
    let status = statusOf(FRESH);
    await serveStatus(page, () => status);
    await openToday(page, width, height);
    await page.waitForLoadState('networkidle');
    // 흔들린 요소를 함께 적어 두어, 실패하면 무엇이 밀렸는지 메시지가 말한다. 오늘 수집 판 안 요소가 든 흔들림만 센다 — 위 머리(셸)의
    // 계정 자리는 세션을 늦게 읽어 들어옴과 무관하게 옆으로 한 번 밀린다(셸 몫, 이 시험 밖).
    await page.evaluate(() => {
      const store = window as unknown as { todayShift: number; todayShiftSources: string[] };
      store.todayShift = 0;
      store.todayShiftSources = [];
      type Shift = PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
        sources: {
          node: Element | null;
          previousRect: DOMRectReadOnly;
          currentRect: DOMRectReadOnly;
        }[];
      };
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Shift[]) {
          if (entry.hadRecentInput) continue;
          if (!entry.sources.some((source) => source.node?.closest('.today-frame'))) continue;
          store.todayShift += entry.value;
          for (const source of entry.sources)
            store.todayShiftSources.push(
              `${source.node?.outerHTML.slice(0, 120)} ${source.previousRect.x},${source.previousRect.y} → ${source.currentRect.x},${source.currentRect.y}`
            );
        }
      }).observe({ type: 'layout-shift', buffered: false });
    });
    const watched = notices(page).locator('[data-key="7002"]');
    const topBefore = await watched.evaluate((element) => (element as HTMLElement).offsetTop);

    await publishRun(page, (next) => {
      status = next;
    });
    await pollUntil(page, school(notices(page), '김해대청초등학교'));
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map((animation) => animation.finished))
    );

    const first = notices(page).locator('[data-kind="row"]').first();
    await expect(first).toContainText('김해대청초등학교');
    await expect(first).toContainText('10:40 받음');
    await expect(page.getByRole('status').filter({ hasText: '새 공고 1건 들어옴' })).toBeAttached();
    const shift = await page.evaluate(() => {
      const store = window as unknown as { todayShift: number; todayShiftSources: string[] };
      return { value: store.todayShift, sources: store.todayShiftSources };
    });
    expect(shift.value, shift.sources.join('\n')).toBe(0);
    expect(await watched.evaluate((element) => (element as HTMLElement).offsetTop)).toBe(topBefore);
    await page.screenshot({ path: `${SHOTS}/today-arrived-${width}.png` });
  });

test('목록의 줄에 초점이 있어 읽는 중이면 새 줄은 `새 공고 N건 · 맨 위로` 뒤에서 기다리고, 누르면 끼우며 초점이 그 줄로 간다', async ({
  page
}) => {
  await page.clock.install({ time: START });
  let status = statusOf(FRESH);
  await serveStatus(page, () => status);
  await openToday(page, 1366, 768);
  await page.waitForLoadState('networkidle');
  // 줄에 초점이 있으면 읽는 중이다(L3 결정). 두 칸 배치는 새 공고 칸이 길어 칸 안이 스크롤되지 않으므로 초점으로 읽는 중을 만든다.
  await school(notices(page), '영광재활원').focus();
  await publishRun(page, (next) => {
    status = next;
  });
  const chip = page.getByRole('button', { name: '새 공고 1건 · 맨 위로' });
  await pollUntil(page, chip);
  // 칸 머리는 위에 붙어 있어 내려 읽는 중에도 칩이 화면 안에 보인다.
  await expect(chip).toBeInViewport();
  await expect(school(notices(page), '김해대청초등학교')).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/today-waiting-1366.png` });

  await chip.click();
  const link = school(notices(page), '김해대청초등학교');
  await expect(link).toBeVisible();
  await expect(link).toBeFocused();
});

test('자동 반영을 멈추면 새 줄을 끼우지 않고 기다리는 건수만 보인다', async ({ page }) => {
  await page.clock.install({ time: START });
  let status = statusOf(FRESH);
  await serveStatus(page, () => status);
  await openToday(page, 1366);
  await page.getByRole('button', { name: '자동 반영 멈춤' }).click();
  await publishRun(page, (next) => {
    status = next;
  });
  await pollUntil(page, page.getByRole('button', { name: '새 공고 1건 · 맨 위로' }));
  await expect(school(notices(page), '김해대청초등학교')).toHaveCount(0);
});

test('`HH:MM에 받은 N건 중 M건 더 보기`를 누르면 그 회차의 나머지 줄을 받아 펼친다', async ({
  page
}) => {
  await serveStatus(page, () => statusOf(FRESH));
  await openToday(page, 1366);
  const more = notices(page).getByRole('button', { name: '07:02에 받은 17건 중 14건 더 보기' });
  await more.click();
  await expect(school(notices(page), '경기 학교 14')).toBeAttached();
  // 누른 단추가 사라져도 초점은 새로 받은 첫 줄로 간다.
  await expect(school(notices(page), '경기 학교 1')).toBeFocused();
  await expect(more).toHaveCount(0);
});

test('시도를 누르면 두 칸이 그 시도로 걸러지고 다시 누르면 풀린다', async ({ page }) => {
  await serveStatus(page, () => statusOf(FRESH));
  await openToday(page, 1366);
  const daejeon = page.getByRole('list', { name: '시도' }).getByRole('button', { name: /대전/ });
  await daejeon.click();
  await expect(daejeon).toHaveAttribute('aria-pressed', 'true');
  await expect(school(notices(page), '동천유치원')).toHaveCount(0);
  await expect(school(notices(page), '대전신일여자고등학교').first()).toBeVisible();
  await expect(page.getByText('대전만 · 받은 시각 순 · 기초금액')).toBeVisible();
  // 거른 칸이 비면 "오늘 없음"이 아니라 조건에 없음이라 말하고 전국 보기를 둔다.
  await expect(page.getByText('조건에 맞는 공고가 없어요')).toBeVisible();
  await expect(page.getByRole('button', { name: '전국 보기' }).first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/today-sido-1366.png`, fullPage: true });

  await daejeon.click();
  await expect(school(notices(page), '동천유치원')).toBeVisible();
});

test('심화 분석 탭 줄은 오늘 수집이 맨 앞이고, 위 메뉴 심화 분석이 오늘 수집을 열며 켜져 있다', async ({
  page
}) => {
  await page.clock.install({ time: START });
  await serveStatus(page, () => statusOf(FRESH));
  await openToday(page, 1366, 768);
  await expect(page.getByText('마지막 수집 9분 전').first()).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: '심화 분석 보기' }).getByRole('link')
  ).toHaveText(['오늘 수집', '내 지역', '전국']);
  const menu = page
    .getByRole('navigation', { name: '주 메뉴' })
    .getByRole('link', { name: '심화 분석' });
  await expect(menu).toHaveAttribute('href', '/analysis/today');
  await expect(menu).toHaveAttribute('aria-current', 'page');
  await page.screenshot({ path: `${SHOTS}/today-first-tab-1366.png` });
});

const LONG_DAY = longDayNoticeRows(35);
const FIRST_PAGE = 20;

/**
 * 대전을 고른 새 공고 읽기를 두 쪽(20줄·15줄)으로 답한다. 첫 읽기(시도 거름 없음)는 RSC가 fixture 서버에서 받아 바꿀 수 없으므로, 브라우저가
 * 읽는 시도 거름 목록으로 이어 붙기를 본다. 둘째 쪽은 `delay`만큼 늦게 답해 받는 동안의 끝 자리를 볼 수 있게 한다.
 */
async function serveLongDaejeon(page: Page, delay = 0) {
  await page.route(`**${intakeTodayV1Operations.listTodayIntake.openApiPath}?*`, async (route) => {
    const url = new URL(route.request().url());
    if (
      url.searchParams.get('kind') !== 'notices' ||
      url.searchParams.get('sido') !== '30' ||
      url.searchParams.has('runId')
    )
      return route.fallback();
    const cursor = url.searchParams.get('cursor');
    if (cursor === null)
      return route.fulfill({
        json: todayResponse('notices', {
          rows: LONG_DAY.slice(0, FIRST_PAGE),
          nextCursor: LONG_DAY[FIRST_PAGE - 1]!.auctionAttemptId
        })
      });
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    return route.fulfill({
      json: todayResponse('notices', { rows: LONG_DAY.slice(FIRST_PAGE), nextCursor: null })
    });
  });
}

const noticeScroll = (page: Page) => page.locator('.today-notices .today-lane-scroll');

/** 오늘 수집 판 안에서 일어난 레이아웃 흔들림을 모은다. 흔들린 요소를 함께 적어 실패하면 무엇이 밀렸는지 메시지가 말한다. */
async function watchTodayShift(page: Page) {
  await page.evaluate(() => {
    const store = window as unknown as { tailShift: number; tailShiftSources: string[] };
    store.tailShift = 0;
    store.tailShiftSources = [];
    type Shift = PerformanceEntry & {
      value: number;
      hadRecentInput: boolean;
      sources: { node: Element | null }[];
    };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Shift[]) {
        if (entry.hadRecentInput) continue;
        if (!entry.sources.some((source) => source.node?.closest('.today-frame'))) continue;
        store.tailShift += entry.value;
        for (const source of entry.sources)
          store.tailShiftSources.push(String(source.node?.outerHTML.slice(0, 120)));
      }
    }).observe({ type: 'layout-shift', buffered: false });
  });
  return async () =>
    page.evaluate(() => {
      const store = window as unknown as { tailShift: number; tailShiftSources: string[] };
      return { value: store.tailShift, sources: store.tailShiftSources };
    });
}

test('1366×768에서 칸 끝에 닿으면 다음 쪽을 이어 붙이고, 다 받으면 끝 표시와 맨 위로를 두며 흔들림이 0이다', async ({
  page
}) => {
  await serveStatus(page, () => statusOf(FRESH));
  await serveLongDaejeon(page, 600);
  await openToday(page, 1366, 768);
  await page
    .getByRole('list', { name: '시도' })
    .getByRole('button', { name: /대전/ })
    .click();
  await expect(school(notices(page), '대전 학교 1')).toBeVisible();
  await expect(school(notices(page), '대전 학교 21')).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  const readShift = await watchTodayShift(page);

  // 칸 안을 끝까지 내린다. 받는 동안 끝 자리는 같은 높이의 뼈대로 선다.
  await noticeScroll(page).evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(page.locator('.today-notices [aria-busy="true"]')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/today-tail-loading-1366.png` });
  await expect(school(notices(page), '대전 학교 35')).toBeAttached();
  // 앞 쪽 줄은 그대로이고 둘째 쪽이 그 아래 이어 붙는다 — 같은 줄이 두 번 서지 않는다.
  await expect(school(notices(page), '대전 학교 21')).toHaveCount(1);

  await noticeScroll(page).evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  const end = page.locator('.today-notices').getByText('오늘 새 공고는 여기까지예요');
  await expect(end).toBeVisible();
  await expect(page.locator('.today-notices').getByRole('button', { name: '더 보기' })).toHaveCount(
    0
  );
  await page.screenshot({ path: `${SHOTS}/today-tail-end-1366.png` });
  const shift = await readShift();
  expect(shift.value, shift.sources.join('\n')).toBe(0);

  await page.locator('.today-notices').getByRole('button', { name: '맨 위로' }).click();
  await expect(school(notices(page), '대전 학교 1')).toBeFocused();
  expect(await noticeScroll(page).evaluate((element) => element.scrollTop)).toBe(0);
});

test('키보드로 칸 끝 더 보기를 누르면 다음 쪽을 받고 초점이 새로 받은 첫 줄로 간다', async ({
  page
}) => {
  await serveStatus(page, () => statusOf(FRESH));
  await serveLongDaejeon(page);
  // 휴대폰 폭은 쪽 하나가 스크롤해 칸 아래 개찰 결과가 이어지므로 끝에 닿아도 스스로 받지 않는다 — 단추가 길이다.
  await openToday(page, 375, 860);
  await page
    .getByRole('list', { name: '시도' })
    .getByRole('button', { name: /대전/ })
    .click();
  await expect(school(notices(page), '대전 학교 1')).toBeVisible();
  const more = page.locator('.today-notices').getByRole('button', { name: '더 보기' });
  await more.scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle');
  await expect(school(notices(page), '대전 학교 21')).toHaveCount(0);

  await more.focus();
  await page.keyboard.press('Enter');
  await expect(school(notices(page), '대전 학교 21')).toBeFocused();
  await expect(
    page.locator('.today-notices').getByText('오늘 새 공고는 여기까지예요')
  ).toBeAttached();
});
