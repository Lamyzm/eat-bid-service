/**
 * @module 책임: 업체 찾기 화면(`/admin/firms/find`)에서 묶음·지역·조건을 고를 때 세 자리의 업체 수가 늘 같은지, 읽는 동안과 읽은 뒤가 밀리지 않는지, 나눌 수 없을
 * 때 까닭을 적는지 브라우저에서 검사한다(#1676).
 *
 * 업체와 기준은 모두 지어낸 fixture다. 시험은 수를 적어 두지 않고 화면의 수끼리 견준다.
 */
import { operatorFirmListV1Operations } from '@eatbid/contracts/api/v1/operator';
import { expect, test, type Page } from '@playwright/test';

import { hydrated } from './support/hydrated';
import { watchShifts } from './support/layout-shifts';
import { FIRMS_SESSION_COOKIE_VALUE, firmList } from './support/operator-firm-list-fixture';
import { signedInStorageState } from './support/session-fixture';

test.use({
  storageState: signedInStorageState('127.0.0.1', FIRMS_SESSION_COOKIE_VALUE),
  viewport: { width: 1366, height: 768 }
});

const LIST_PATH = operatorFirmListV1Operations.getOperatorFirmList.openApiPath;

const main = (page: Page) => page.locator('#main-content');
const rail = (page: Page) => main(page).getByRole('navigation', { name: '지역·품목' });
const panel = (page: Page) => main(page).getByRole('region', { name: '업체 목록' });
const title = (page: Page) => panel(page).getByRole('heading', { level: 2 });
const groups = (page: Page) => main(page).getByRole('group', { name: '업체 묶음' });
const lines = (page: Page) => panel(page).locator('li[data-firm]');
const countIn = (text: string | null) =>
  Number(/([\d,]+)곳$/u.exec(text ?? '')?.[1]?.replaceAll(',', ''));

async function open(page: Page, search = '') {
  await page.goto(`/admin/firms/find${search}`);
  await expect(title(page)).toBeVisible();
  await hydrated(main(page).getByRole('searchbox', { name: '상호명으로 검색' }));
}

/** 칸보다 길어 뒤가 잘린 글이다. 낭독기만 읽는 1px 글은 뺀다. */
function clippedTexts(page: Page) {
  return main(page).evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>('*')]
      .filter(
        (node) =>
          node.clientWidth > 1 &&
          [...node.childNodes].some(({ nodeType }) => nodeType === Node.TEXT_NODE) &&
          getComputedStyle(node).overflow !== 'visible' &&
          (node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight + 1)
      )
      .map(({ textContent }) => textContent)
  );
}

/** 읽기 응답을 이 자료로 바꾼다. 자료의 기준이 없거나 아직 세지 않은 때를 만든다. */
async function answer(page: Page, body: ReturnType<typeof firmList>) {
  await page.route(
    (url) => url.pathname === LIST_PATH,
    (route) => route.fulfill({ json: body })
  );
}

test('고른 지역의 업체 수가 왼쪽 칸과 제목과 줄에서 같고 주소로 다시 열어도 그대로다', async ({
  page
}) => {
  await open(page);
  const total = await groups(page).getByRole('button', { pressed: true }).textContent();
  await expect(rail(page).getByRole('button', { name: /^전체/u })).toContainText(
    `${/([\d,]+)$/u.exec(total ?? '')?.[1]}곳`
  );

  const second = rail(page).getByRole('listitem').nth(2).getByRole('button');
  const picked = (await second.textContent())!;
  await second.click();
  await expect(title(page)).toHaveText(new RegExp(`${countIn(picked)}곳$`, 'u'));
  await expect(lines(page)).toHaveCount(Math.min(15, countIn(picked)));
  await expect(second).toHaveAttribute('aria-current', 'true');

  const name = (await title(page).textContent())!;
  await page.reload();
  await expect(title(page)).toHaveText(name);
});

test('더 보기를 누르면 새 첫 줄로 초점이 가고 업체를 보고 돌아와도 늘린 줄이 남는다', async ({
  page
}) => {
  await open(page, '?place=all');
  await expect(lines(page)).toHaveCount(15);
  await panel(page).getByRole('button', { name: '15곳 더 보기' }).press('Enter');
  await expect(lines(page)).toHaveCount(30);
  await expect(lines(page).nth(15).getByRole('link')).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/admin\/firms\/\d+$/u);
  await page.goBack();
  await expect(lines(page)).toHaveCount(30);
});

test('고른 묶음에 업체가 없으면 넓히는 단추로 모든 업체를 본다', async ({ page }) => {
  await answer(
    page,
    firmList({
      firms: firmList().firms.map((firm) => ({
        ...firm,
        standing: firm.standing && { ...firm.standing, awardedFew: false }
      }))
    })
  );
  await open(page);
  await expect(main(page).getByText('조건에 맞는 업체가 없어요')).toBeVisible();
  await main(page).getByRole('button', { name: '모든 업체 보기' }).press('Enter');
  await expect(lines(page)).not.toHaveCount(0);
  // 누른 단추가 사라져도 목록에서 이어진다.
  await expect(panel(page)).toBeFocused();
});

test('빼 둔 업체를 다시 보이면 수가 늘고 머리의 해제를 누르면 돌아온다', async ({ page }) => {
  await open(page, '?group=all&place=all');
  const before = countIn(await title(page).textContent());
  await panel(page).getByRole('button', { name: '조건', exact: true }).click();
  await page.getByRole('switch', { name: '우리 고객 빼기' }).click();
  await page.getByRole('button', { name: /곳 보기$/u }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(countIn(await title(page).textContent())).toBeGreaterThan(before);

  await panel(page).getByRole('button', { name: '우리 고객도 보기 해제' }).click();
  await expect(title(page)).toHaveText(new RegExp(`${before}곳$`, 'u'));
  // 누른 단추가 사라진 뒤에도 키보드가 그 자리에서 이어진다.
  await expect(panel(page).getByRole('button', { name: '조건', exact: true })).toBeFocused();
});

test('추천이 나오는 공고가 적은 업체는 처음에 빠지고 다시 보이면 서랍에 적힌 수만큼 는다', async ({
  page
}) => {
  await open(page, '?group=all&place=all&view=table&sort=recommendable.asc');
  const before = countIn(await title(page).textContent());
  const limit = Number(firmList().rule!.recommendableShareBelow!.value) * 100;
  const headers = await panel(page).getByRole('columnheader').allTextContents();
  const column = headers.findIndex((header) => header.includes('추천이 나오는'));
  const shares = () =>
    panel(page)
      .getByRole('row')
      .evaluateAll(
        (rows, at) =>
          rows
            .slice(1)
            .map((row) => Number.parseInt(row.querySelectorAll('td')[at]!.textContent, 10)),
        column
      );
  const kept = await shares();
  expect(kept).toEqual(kept.toSorted((left, right) => left - right));
  expect(kept[0]).toBeGreaterThanOrEqual(limit);

  await panel(page).getByRole('button', { name: '조건', exact: true }).click();
  const few = page.getByRole('dialog').locator('label', { hasText: '추천이 나오는 공고가' });
  const hidden = countIn(await few.textContent());
  expect(hidden).toBeGreaterThan(0);
  await few.getByRole('switch').click();
  await page.getByRole('button', { name: /곳 보기$/u }).click();
  await expect(title(page)).toHaveText(
    new RegExp(`${(before + hidden).toLocaleString('ko-KR')}곳$`, 'u')
  );
  expect((await shares())[0]).toBeLessThan(limit);

  // 업체 한 곳의 비율도 표와 같다.
  const first = panel(page).getByRole('row').nth(1);
  const share = (await first.locator('td').nth(column).textContent())!;
  await first.getByRole('link').click();
  await expect(
    main(page).getByText(new RegExp(`^추천이 나오는 공고 [\\d,]+건 · ${share}$`, 'u'))
  ).toBeVisible();
});

test('지역을 고르지 않은 첫 화면에서 조건을 켜고 꺼도 보던 지역이 그대로이고 적힌 수만큼 는다', async ({
  page
}) => {
  await open(page, '?group=all');
  const first = (await title(page).textContent())!;
  await panel(page).getByRole('button', { name: '조건', exact: true }).click();
  const few = page.getByRole('switch', { name: /추천이 나오는 공고가/u });
  await expect(few).toHaveAccessibleDescription('오른쪽 숫자는 조건을 켜면 빠지는 업체 수예요');
  const hidden = countIn(
    await page
      .getByRole('dialog')
      .locator('label', { hasText: '추천이 나오는 공고가' })
      .textContent()
  );
  expect(hidden).toBeGreaterThan(0);
  await few.click();
  await page.getByRole('button', { name: /곳 보기$/u }).click();
  await expect(title(page)).toHaveText(
    first.replace(/[\d,]+곳$/u, `${(countIn(first) + hidden).toLocaleString('ko-KR')}곳`)
  );

  await panel(page)
    .getByRole('button', { name: /추천이 나오는 공고가/u })
    .click();
  await expect(title(page)).toHaveText(first);
});

test('추천이 나오는 공고의 기준을 정하기 전에는 비율만 보이고 세기 전에는 비율도 없다', async ({
  page
}) => {
  const full = firmList();
  const firms = full.firms.map((firm) => ({
    ...firm,
    setAside: firm.setAside.filter((reason) => reason !== 'few-recommendable')
  }));
  const share = page.getByRole('columnheader', { name: /추천이 나오는/u });
  const few = page.getByRole('switch', { name: /추천이 나오는 공고가/u });
  const openConditions = async () => {
    await open(page, '?group=all&place=all&view=table');
    await panel(page).getByRole('button', { name: '조건', exact: true }).click();
    await expect(page.getByRole('switch', { name: '우리 고객 빼기' })).toBeVisible();
  };

  await answer(page, firmList({ rule: { ...full.rule!, recommendableShareBelow: null }, firms }));
  await openConditions();
  await expect(few).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(share).toBeVisible();

  await answer(
    page,
    firmList({ firms: firms.map((firm) => ({ ...firm, recommendableBids: null })) })
  );
  await openConditions();
  await expect(few).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(share).toHaveCount(0);
});

test('상호로 찾으면 묶음과 지역에 상관없이 찾고 빼 둔 까닭을 줄에 적는다', async ({ page }) => {
  const customer = firmList().firms.find(({ setAside }) => setAside.includes('customer'))!;
  await open(page);
  const search = main(page).getByRole('searchbox', { name: '상호명으로 검색' });
  await search.pressSequentially(customer.supplierLabel!);
  await expect(title(page)).toHaveText(/^찾은 업체/u);
  await expect(
    lines(page).filter({ hasText: customer.supplierLabel! }).filter({ hasText: '우리 고객' })
  ).not.toHaveCount(0);

  // 묶음을 누르면 찾기를 그치고 그 묶음을 보인다. 찾기 전에 고른 묶음을 다시 눌러도 돌아간다.
  await groups(page)
    .getByRole('button', { name: /^많이 넣고 낙찰은 적은 업체/u })
    .click();
  await expect(search).toHaveValue('');
  await expect(title(page)).not.toHaveText(/^찾은 업체/u);

  await search.fill('없는 상호');
  await expect(main(page).getByText('그 이름의 업체가 없어요')).toBeVisible();
});

test('점을 누르면 그 업체가 그림 아래에 나오고 1366 화면에 한눈에 들어온다', async ({ page }) => {
  await open(page, '?view=dots');
  await expect(lines(page)).toHaveCount(1);
  await expect(lines(page)).toBeInViewport({ ratio: 1 });
  const first = await lines(page).getAttribute('data-firm');

  const dots = panel(page).getByRole('group', { name: /^방향키로 점을 옮기면/u });
  await dots.focus();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(lines(page)).not.toHaveAttribute('data-firm', first!);

  // 선과 칠한 자리의 이름은 범례에만 적는다. 그림 안에 적으면 그 밑의 점이 보이지 않는다.
  await expect(panel(page).getByText('참여 업체 평균', { exact: true })).not.toHaveCount(0);
  await expect(dots.getByText('참여 업체 평균', { exact: true })).toHaveCount(0);
  await expect(dots.getByText('많이 넣고 낙찰은 적은 업체')).toHaveCount(0);
});

for (const width of [390, 1366]) {
  test(`${width}px에서 긴 상호와 뺀 까닭과 제목 옆 글이 잘리지 않고 상호는 두 줄 안에 든다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 844 });
    const search = `q=${encodeURIComponent('농업회사법인 주식회사')}&shown=inactive`;
    for (const view of ['list', 'table']) {
      await open(page, `?${search}&view=${view}`);
      await expect(panel(page).getByText('목록에서 뺀 업체도 함께 찾아요')).toBeVisible();
      const names = panel(page).getByRole('link', { name: /^농업회사법인 주식회사/u });
      await expect(names).toHaveCount(2);
      expect(await clippedTexts(page), view).toEqual([]);
      const lineCounts = await names.evaluateAll((links) =>
        links.map((link) =>
          Math.round(link.clientHeight / Number.parseFloat(getComputedStyle(link).lineHeight))
        )
      );
      expect(Math.max(...lineCounts), view).toBeLessThanOrEqual(2);
    }
  });
}

test('전체 표의 머리글을 누르면 그 열의 순서로 서고 주소에 남는다', async ({ page }) => {
  await open(page, '?place=all&view=table');
  const head = page.getByRole('columnheader', { name: /투찰/u }).first();
  const button = head.getByRole('button');
  await button.press('Enter');
  await expect(head).toHaveAttribute('aria-sort', 'descending');
  // 표를 새로 만들면 초점을 잃어 키보드로 한 번 더 눌러 뒤집을 수 없다.
  await expect(button).toBeFocused();
  await expect(page).toHaveURL(/sort=bids\.desc/u);
  const bids = await panel(page)
    .getByRole('row')
    .evaluateAll((rows) =>
      rows.slice(1).map((row) => Number(row.querySelectorAll('td')[2]?.textContent))
    );
  expect(bids).toHaveLength(15);
  expect(bids).toEqual(bids.toSorted((left, right) => right - left));
});

test('1366px에서 모든 지역을 표로 보아도 담기 단추가 옆으로 밀려나지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page, '?group=all&place=all&view=table');
  const pick = panel(page)
    .getByRole('row')
    .nth(1)
    .getByRole('button', { name: /담기|담김/u });
  await expect(pick).toBeInViewport({ ratio: 1 });
});

test('업체 목록을 읽는 동안과 읽은 뒤에 화면이 밀리지 않는다', async ({ page }) => {
  const { promise: held, resolve: release } = Promise.withResolvers<void>();
  await page.route(
    (url) => url.pathname === LIST_PATH,
    async (route) => {
      await held;
      await route.fulfill({ json: firmList() });
    }
  );
  await page.goto('/admin/firms/find');
  await hydrated(main(page).getByRole('searchbox', { name: '상호명으로 검색' }));
  await page.waitForLoadState('load');
  const shifted = await watchShifts(page);
  release();
  await expect(title(page)).toBeVisible();
  await page.waitForTimeout(300);
  expect(await shifted()).toBe(0);
});

test('아직 계산하지 않았거나 읽지 못하면 까닭을 적는다', async ({ page }) => {
  await answer(page, firmList({ period: null, firms: [] }));
  await page.goto('/admin/firms/find');
  await expect(main(page).getByText('업체별 투찰과 낙찰을 아직 계산하지 않았어요')).toBeVisible();

  await page.unrouteAll({ behavior: 'wait' });
  await page.route(
    (url) => url.pathname === LIST_PATH,
    (route) => route.fulfill({ status: 500, json: {} })
  );
  await page.reload();
  await expect(main(page).getByText('업체 목록을 불러오지 못했어요')).toBeVisible();
  await page.unrouteAll({ behavior: 'wait' });
  await main(page).getByRole('button', { name: '다시 시도' }).click();
  await expect(title(page)).toBeVisible();
});

test('나누는 기준이 없으면 모든 업체만 보이고 까닭을 적는다', async ({ page }) => {
  const full = firmList();
  await answer(
    page,
    firmList({
      rule: null,
      countedHighBidFloorMultiplier: null,
      firms: full.firms.map((firm) => ({
        ...firm,
        highBids: null,
        standing: null,
        setAside: firm.setAside.filter((reason) => reason === 'customer' || reason === 'declined')
      }))
    })
  );
  await open(page);
  await expect(
    main(page).getByText('업체를 나누는 기준을 아직 정하지 않아 전체 업체를 보여 줘요')
  ).toBeVisible();
  await expect(groups(page).getByRole('button', { pressed: true })).toHaveText(/^모든 업체/u);
  await expect(groups(page).getByRole('button', { name: '많이 넣는 업체' })).toBeDisabled();
});

test('높은 투찰을 아직 세지 않았으면 낙찰이 적은 업체를 나누지 않는다', async ({ page }) => {
  await answer(
    page,
    firmList({
      countedHighBidFloorMultiplier: null,
      firms: firmList().firms.map((firm) => ({
        ...firm,
        highBids: null,
        standing: firm.standing && {
          ...firm.standing,
          awardedFew: null,
          awardedPercentOfAverage: null
        }
      }))
    })
  );
  await open(page);
  await expect(
    main(page).getByText('낙찰이 적은 업체는 높은 투찰 건수를 계산한 뒤에 고를 수 있어요')
  ).toBeVisible();
  await expect(groups(page).getByRole('button', { pressed: true })).toHaveText(/^많이 넣는 업체/u);
});

for (const width of [390, 768, 1366, 1920, 2560]) {
  test(`${width}px에서 세 가지 보기가 옆으로 넘치지 않고 잘린 글이 없다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const view of ['list', 'dots', 'table']) {
      await open(page, `?place=all&view=${view}`);
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(over, view).toBeLessThanOrEqual(0);
      expect(await clippedTexts(page), view).toEqual([]);
    }
  });
}

test('휴대폰 폭에서는 제목을 눌러 지역을 고르고 조건에서 보기를 바꾼다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const before = await title(page).textContent();
  await title(page).getByRole('button').click();
  const sheet = page.getByRole('dialog', { name: '지역·품목 고르기' });
  await sheet.getByRole('listitem').nth(3).getByRole('button').click();
  await expect(sheet).toBeHidden();
  await expect(title(page)).not.toHaveText(before!);

  await panel(page).getByRole('button', { name: '조건', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '점 그래프' }).click();
  await page.getByRole('button', { name: /곳 보기$/u }).click();
  await expect(panel(page).getByRole('group', { name: /^방향키로 점을 옮기면/u })).toBeVisible();
});

test('전화번호 있는 업체만 켜면 표시가 붙은 업체만 남고 주소로 다시 열어도 그대로다', async ({
  page
}) => {
  await open(page, '?group=all&place=all');
  const marked = lines(page).filter({ hasText: '전화번호 있음' });
  await expect(marked.first()).toBeVisible();
  const before = countIn(await title(page).textContent());

  await panel(page).getByRole('button', { name: '조건', exact: true }).click();
  await page.getByRole('switch', { name: '전화번호 있는 업체만' }).click();
  await page.keyboard.press('Escape');

  await expect(page).toHaveURL(/phone=true/u);
  await expect.poll(async () => countIn(await title(page).textContent())).toBeLessThan(before);
  await expect(marked).toHaveCount(await lines(page).count());

  await page.reload();
  await expect(title(page)).toBeVisible();
  await expect(marked).toHaveCount(await lines(page).count());
});
