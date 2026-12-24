/**
 * @module 책임: 넣을 공고(W2, #921)를 긴 이름 10곳 계정으로 띄워 네 폭(1366·1920·3840·400)에서 콘솔 오류·초록·답 숫자 하나·가로 넘침을
 * 보고, 이름 말줄임과 전체 이름, 마감 막대, 수집 즉시 반영(들어옴·멈춤·조건 밖)이 사용자 눈에 맞게 움직이는지 검사한다.
 *
 * 첫 읽기는 RSC가 fixture 서버에서 받고, 수집 표지와 바뀐 줄은 브라우저가 30초마다 읽는다. 들어옴은 브라우저 요청을 `page.route`로 바꿔
 * build를 올리고 시계를 30초 앞당겨 다음 읽기를 부른다.
 */
import { intakeV1Operations } from '@eatbid/contracts/api/v1/intake';
import { myBidBoardArrivalsV1Operations } from '@eatbid/contracts/api/v1/me';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { ARRIVING_ROWS, kst } from '../src/app/(workspace)/work/__fixtures__/work-board';
import {
  collectConsoleErrors,
  expectNoComputedGreen,
  expectOneAnswerNumber
} from './support/screen-checks';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';
import { WORK_BUILD_ID } from './support/work-board-fixture';

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}10`) });

// 셸의 provider 세션 hook이 `/api/auth/get-session`을 읽는다. fixture 서버는 provider 경로를 재현하지 않아 404가 콘솔 오류로 남으므로
// 로그인 주체 없음(null)으로 답한다 — 404일 때와 hook이 읽는 값이 같다. 화면은 canonical 세션 계약(fixture)으로 열린다.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
});

const SHOTS = 'test-results/work-screen';
const ARRIVED_AT = kst('2026-12-14', '07:31');
const NEXT_BUILD = String(Number(WORK_BUILD_ID) + 1);
/** 마감이 가장 늦어 목록 끝에 서는 공고다. 시험 자료에 상세가 없어 읽기 실패 화면이 뜨지만, 떠났다 돌아오는 것만 보면 된다. */
const LEAVE_FOR = '/auctions/507';

const list = (page: Page) =>
  page.locator('#main-content').getByRole('table', { name: '넣을 공고' });

/** 브라우저의 첫 수집 표지 응답이다. 화면을 띄우기 전에 불러 두어야 놓치지 않는다. */
const intakeRead = (page: Page) =>
  page.waitForResponse((response) =>
    response.url().includes(intakeV1Operations.getIntakeStatus.openApiPath)
  );

async function openWork(page: Page, width: number, search = '') {
  await page.setViewportSize({ width, height: width === 400 ? 860 : 900 });
  await page.goto(`/work${search}`);
  await expect(list(page).getByText('김해율하중학교', { exact: true })).toBeVisible();
}

/**
 * 화면이 첫 build에 맞춘 뒤 부른다. 그 뒤의 수집 표지 읽기부터 build가 하나 오르고, 바뀐 줄 읽기는 들어온 두 공고(김해 508·양산 509)를
 * 준다. 화면을 띄우기 전에 걸면 첫 읽기를 몇 번 하느냐(개발 모드의 두 번 마운트 등)에 따라 화면이 오른 build를 처음 build로 삼는다.
 */
async function stageArrivals(page: Page, firstIntake: Promise<unknown>) {
  // 브라우저가 첫 표지를 읽은 뒤라야 그 build가 비교 기준이 된다. 그 전에 걸면 오른 build를 처음 build로 삼아 들어옴이 없다.
  await firstIntake;
  await page.route(`**${intakeV1Operations.getIntakeStatus.openApiPath}`, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({
      response,
      json: {
        ...body,
        visible: { ...body.visible, openAuctionBuildId: NEXT_BUILD },
        asOf: ARRIVED_AT
      }
    });
  });
  await page.route(
    `**${myBidBoardArrivalsV1Operations.listMyBidBoardArrivals.openApiPath}?*`,
    (route) =>
      route.fulfill({
        json: {
          kind: 'rows',
          ids: ARRIVING_ROWS.map((row) => ({ auctionId: row.auctionId, arrivedAt: ARRIVED_AT })),
          throughBuildId: NEXT_BUILD,
          asOf: ARRIVED_AT
        }
      })
  );
}

/**
 * 표지 읽기 주기(30초)를 시계로 앞당겨 `expected`가 보일 때까지 다음 읽기를 부른다. 화면을 띄우기 전에 시계를 심어야 앞당길 수 있다. 첫
 * 읽기의 응답이 화면에 닿기 전에 앞당기면 다음 읽기 타이머가 그 뒤에 서므로 한 번으로 끝나지 않을 수 있어 되풀이한다.
 */
async function pollUntil(page: Page, expected: Locator) {
  await expect(async () => {
    await page.clock.fastForward('00:31');
    await expect(expected).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

for (const width of [1366, 1920, 3840, 400] as const) {
  test(`${width}폭에서 콘솔 오류·초록 없이 답 숫자 하나로 서고 문서와 값 칸이 옆으로 넘치지 않는다`, async ({
    page
  }) => {
    const console = collectConsoleErrors(page);
    await openWork(page, width);
    await page.waitForLoadState('networkidle');

    await expectNoComputedGreen(page);
    await expectOneAnswerNumber(page);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    ).toBeLessThanOrEqual(0);

    // 줄의 칸마다 자기 칸 밖으로 글이 나가지 않는다. 긴 이름은 말줄임으로 잘리고 전체 이름은 DOM 글로 남는다.
    const cells = await list(page).evaluate((table) =>
      [...table.querySelectorAll('[role="cell"]')]
        // 좁은 폭의 하한율 칸은 낭독용으로만 남긴 숨은 칸(1px)이라 잰다면 늘 넘친다.
        .filter(
          (cell) =>
            cell.getBoundingClientRect().width > 0 && getComputedStyle(cell).position !== 'absolute'
        )
        .map((cell) => cell.scrollWidth - cell.clientWidth)
    );
    expect(Math.max(0, ...cells), '칸 넘침').toBeLessThanOrEqual(1);

    if (width !== 400) {
      const name = list(page)
        .locator('[data-slot="bid-value-cell"] .truncate')
        .filter({ hasText: '평창영월정선축산업협동조합 하나로마트 정선점' })
        .first();
      await expect(name).toHaveText('평창영월정선축산업협동조합 하나로마트 정선점');
      const clipped = await name.evaluate(
        (element) =>
          getComputedStyle(element).textOverflow === 'ellipsis' &&
          element.scrollWidth >= element.clientWidth
      );
      expect(clipped, '긴 이름은 끝을 말줄임한다').toBe(true);
      // 값 칸은 접지 않고 잇달아 두고(확정 시안 work.html) 값 칸이 둘 이상인 줄은 `전체 N곳` 단추로 사업장마다의 값을 연다. 지역 미정
      // 사업장은 `값 안 받는 곳 N곳`이다.
      await expect(list(page).getByRole('button', { name: /곳 더보기$/ })).toHaveCount(0);
      await expect(
        list(page).getByRole('button', { name: '사업장 8곳 값 전체 보기' }).first()
      ).toBeVisible();
      // 보이는 값 칸은 통째로 선다 — 칸 오른쪽 끝이 값 칸 줄 밖으로 나가 반쯤 잘리지 않는다(값 숫자가 다른 숫자로 읽힘, #1106).
      const cut = await list(page).evaluate((table) =>
        [...table.querySelectorAll('.work-value-run')].flatMap((run) => {
          const edge = run.getBoundingClientRect().right;
          return [...run.children]
            .filter((cell) => getComputedStyle(cell).display !== 'none')
            .map((cell) => cell.getBoundingClientRect().right - edge)
            .filter((over) => over > 0.5);
        })
      );
      expect(cut, '반쯤 잘린 값 칸').toEqual([]);
      await expect(list(page).getByText('값 안 받는 곳 2곳').first()).toBeVisible();
    } else {
      // 좁은 폭은 사업장 칸 대신 값 범위 한 줄이다(소수 셋, 단위 %).
      await expect(list(page).getByText('90.018–90.113%').first()).toBeVisible();
    }

    await page.screenshot({
      path: `${SHOTS}/work-${width}.png`,
      fullPage: true,
      caret: 'initial'
    });
    console.expectNone();
  });
}

test('마감 막대는 기본 선 색이고 누른 묶음만 브랜드 색이며 그 묶음 머리로 간다', async ({
  page
}) => {
  await openWork(page, 1366);
  const bars = page.getByRole('navigation', { name: '마감 시각으로 가기' }).getByRole('link');
  await expect(bars).toHaveCount(2);
  await bars.nth(1).click();
  await expect(page).toHaveURL(/#due-today-10:00$/);
  await expect(bars.nth(1)).toHaveAttribute('aria-current', 'location');
  await expect(bars.nth(0)).not.toHaveAttribute('aria-current', 'location');
  await expect(page.locator('[id="due-today-10:00"]')).toBeInViewport();
});

test('같은 학교가 이어지는 줄은 꺾은 선 하나만 보이고 학교 이름은 낭독으로만 읽힌다', async ({ page }) => {
  await openWork(page, 1366);
  const rows = list(page).getByRole('row').filter({ hasText: '김해삼성초등학교' });
  await expect(rows).toHaveCount(2);
  // 둘째 줄의 링크는 학교 이름으로 읽히지만 이름 글은 눈에 보이지 않는다(회색 이름 되풀이 없음). 꺾은 선은 글자 `└`가 아니라 테두리다.
  const link = rows.nth(1).getByRole('link', { name: '김해삼성초등학교', exact: true });
  await expect(link).toBeVisible();
  await expect(link.getByText('김해삼성초등학교')).toHaveClass(/sr-only/);
  await expect(rows.nth(1).getByText('└')).toHaveCount(0);
});

test('새 공고가 들어오면 목록에 끼고 머리가 건수를 말하며 줄에 들어옴 표지가 붙는다', async ({
  page
}) => {
  await page.clock.install({ time: new Date('2026-12-13T22:30:00Z') });
  const firstIntake = intakeRead(page);
  await openWork(page, 1366);
  await stageArrivals(page, firstIntake);
  await pollUntil(page, list(page).getByText('김해대청초등학교', { exact: true }));

  await expect(list(page).getByText('양산웅상중학교', { exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: '새 공고 2건 들어옴' })).toBeAttached();
  await expect(list(page).getByText('방금 들어옴').first()).toBeVisible();
  // 끼운 줄의 자리 옮김(transform 전환)이 끝난 뒤 찍는다. 도중에 찍으면 아래 묶음이 겹쳐 보인다.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished))
  );
  await page.screenshot({ path: `${SHOTS}/work-arrived-1366.png` });
});

test('자동 반영을 멈추면 새 공고를 끼우지 않고 기다리는 건수만 보인다', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-13T22:30:00Z') });
  const firstIntake = intakeRead(page);
  await openWork(page, 1366);
  await stageArrivals(page, firstIntake);
  await page.getByRole('button', { name: '자동 반영 멈춤' }).click();
  const waiting = page.getByRole('button', { name: /새 공고 2건 · 맨 위로/ });
  await pollUntil(page, waiting);
  await expect(list(page).getByText('김해대청초등학교', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/work-paused-1366.png` });

  await waiting.click();
  await expect(list(page).getByText('김해대청초등학교', { exact: true })).toBeVisible();
});

test.describe('공고에 다녀온 뒤', () => {
  // dev 서버는 처음 여는 화면을 그때 컴파일한다. 공고를 누른 뒤에 컴파일하면 느린 러너에서 주소가 늦게 바뀌어 먼저 한 번 연다.
  test.beforeAll(async ({ request }) => {
    await request.get(LEAVE_FOR);
  });

  test('`맨 위로`로 새 공고를 끼웠어도 초점과 보던 자리가 새 공고로 옮겨 가지 않는다', async ({
    page
  }) => {
    await page.clock.install({ time: new Date('2026-12-13T22:30:00Z') });
    const firstIntake = intakeRead(page);
    await openWork(page, 1366);
    // 목록이 창보다 길어야 내려 볼 자리가 있다.
    await page.setViewportSize({ width: 1366, height: 520 });
    await stageArrivals(page, firstIntake);
    await page.getByRole('button', { name: '자동 반영 멈춤' }).click();
    const waiting = page.getByRole('button', { name: /새 공고 2건 · 맨 위로/ });
    await pollUntil(page, waiting);
    await waiting.click();
    // eaT에서 여는 링크의 이름에도 학교 이름이 들어 있어 이름을 통째로 견준다.
    const arrived = list(page).getByRole('link', { name: '김해대청초등학교', exact: true });
    await expect(arrived).toBeFocused();

    const last = list(page).locator(`a[href="${LEAVE_FOR}"]`);
    await last.scrollIntoViewIfNeeded();
    // 누르기 직전의 자동 스크롤까지 담으려고 누르는 순간의 자리를 잰다.
    await page.evaluate(() =>
      document.addEventListener(
        'click',
        () => sessionStorage.setItem('scroll-at-leave', String(window.scrollY)),
        { capture: true, once: true }
      )
    );
    await last.click();
    await expect(page).toHaveURL(LEAVE_FOR);
    const seen = Number(await page.evaluate(() => sessionStorage.getItem('scroll-at-leave')));
    expect(seen).toBeGreaterThan(0);
    await page.goBack();
    await expect
      .poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - seen))
      .toBeLessThanOrEqual(2);
    await expect(last).toBeInViewport();
    await expect(arrived).not.toBeFocused();
  });
});

test('걸어 둔 조건 밖의 새 공고는 끼우지 않고 숨긴 건수와 조건 지우기를 보인다', async ({
  page
}) => {
  await page.clock.install({ time: new Date('2026-12-13T22:30:00Z') });
  // 김해 지역만 고른다. 양산 공고(509)는 조건 밖이다.
  const firstIntake = intakeRead(page);
  await openWork(page, 1366, '?area=4901');
  await stageArrivals(page, firstIntake);
  await pollUntil(page, list(page).getByText('김해대청초등학교', { exact: true }));

  await expect(list(page).getByText('양산웅상중학교', { exact: true })).toHaveCount(0);
  await expect(page.getByText('걸어 둔 조건으로 숨긴 새 공고 1건')).toBeVisible();
  await expect(page.getByRole('button', { name: '조건 지우기' })).toBeVisible();
  // 끼운 줄의 자리 옮김(transform 전환)이 끝난 뒤 찍는다. 도중에 찍으면 아래 묶음이 겹쳐 보인다.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished))
  );
  await page.screenshot({ path: `${SHOTS}/work-outside-1366.png` });
});

test('좁은 폭의 값 전체 보기 단추는 키보드로 열려 사업장마다의 이름과 값을 보인다', async ({ page }) => {
  await openWork(page, 400);
  const fold = list(page)
    .getByRole('button', { name: /^사업장 \d+곳 값 전체 보기$/ })
    .first();
  await fold.focus();
  await page.keyboard.press('Enter');
  const panel = page.locator('[data-slot="popover-content"]');
  await expect(panel.getByRole('listitem').first()).toBeVisible();
  await expect(panel.getByText(/\d+\.\d{3}%/).first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/work-fold-open-400.png` });
});

test('조건 판은 사업장을 한 묶음으로 두고 넣을 지역이 미정인 사업장은 아래쪽에 지역 미정 표지를 단다', async ({
  page
}) => {
  await openWork(page, 1366);
  // 조건 단추와 조건 판은 사업장을 값이 나오는 곳과 아닌 곳으로 나눠 부르지 않는다(2026-12-15 사장님 결정). 줄의 `값 안 받는 곳 N곳`은
  // 확정 시안 work.html의 값 칸 글이라 목록에만 있다(#1106).
  const chip = page.getByRole('button', { name: /^사업장 10곳/ });
  await expect(chip).toHaveText(/^사업장 10곳$/);
  await chip.click();
  const panel = page.getByRole('dialog', { name: '조건' });
  await expect(panel.getByText(/값 (안 )?받는 곳/)).toHaveCount(0);
  await expect(panel.getByText('사업장', { exact: true })).toBeVisible();
  const rows = panel.locator('[data-slot="condition-row"]');
  const businessRows = rows.filter({ has: page.locator('[data-slot="badge"]') });
  await expect(businessRows).toHaveCount(2);
  await expect(businessRows.first()).toContainText('지역 미정');
  await expect(businessRows.first().locator('[data-slot="badge"]')).toHaveAttribute(
    'title',
    '넣을 지역이 정해지면 값이 나와요'
  );
  // 지역 미정 두 곳은 사업장 묶음의 맨 아래 두 줄이다.
  const texts = await rows.allTextContents();
  const unsetAt = texts.flatMap((text, index) => (text.includes('지역 미정') ? [index] : []));
  expect(unsetAt).toEqual([8, 9]);
  await businessRows.last().scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/work-conditions-1366.png` });
});

test('400폭에서도 조건 판·마감 막대·목록이 한 열로 서고 값은 범위 한 줄이다', async ({ page }) => {
  await openWork(page, 400);
  await expect(page.getByRole('navigation', { name: '마감 시각으로 가기' })).toBeVisible();
  const row = list(page).getByRole('row').filter({ hasText: '양산물금고등학교' });
  await expect(row.locator('.work-values-narrow')).toHaveText(/^89\.99\d%$/);
  await page.screenshot({ path: `${SHOTS}/work-400.png` });
});
