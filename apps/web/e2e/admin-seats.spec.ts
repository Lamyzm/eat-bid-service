/**
 * @module 책임: 자리 화면(`/admin/seats`)에서 빠르게 두 번 누르거나 Enter를 연달아 누르고 누르고 있어도, 고르지 않은 고객이 저장되거나 빠지지 않는지
 * 브라우저에서 검사한다(#1600). 칸을 누르면 창이 그 위에 열리고, 고객을 넣으면 목록이 밀려 같은 자리에 다른 단추가 들어서기 때문이다.
 *
 * 쓰기 요청은 브라우저에서 가로채 누구를 어느 자리에 보냈는지 적는다. 자리와 고객은 fixture 서버의 합성 표본이다.
 */
import {
  operatorAccountSeatV1Operations,
  operatorCustomerV1Operations
} from '@eatbid/contracts/api/v1/operator';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { hydrated } from './support/hydrated';
import {
  FIRST_OCCUPIED,
  SEATS_SESSION_COOKIE_VALUE,
  customerList,
  seatAccount,
  seatBoard
} from './support/operator-seats-fixture';
import { signedInStorageState } from './support/session-fixture';

test.use({ storageState: signedInStorageState('127.0.0.1', SEATS_SESSION_COOKIE_VALUE) });

const SEATS_PATH = operatorAccountSeatV1Operations.listOperatorSeats.openApiPath;
const CUSTOMERS_PATH = operatorCustomerV1Operations.listOperatorCustomers.openApiPath;
/** 첫 묶음은 고객 번호, 둘째 묶음은 뺄 자리 번호다. */
const WRITE_PATH = /\/customers\/(\d+)\/seats(?:\/(\d+))?$/u;
/** 창이 막 바뀐 뒤의 누름을 버리는 시간(0.5초)이 지날 때까지다. 사람이 창을 보고 누르는 누름은 이보다 늦다. */
const AFTER_GUARD = 700;
/** 두 번 누르기로 보는 가장 긴 간격이다. 화면도 창이 바뀐 뒤 이 시간 동안의 누름을 버린다. */
const DOUBLE_CLICK = 500;
/** 둘째 누름까지의 시간이다. 창이 그려지기 전, 그려진 직후, 느린 두 번 누르기다. */
const DOUBLE_CLICK_GAPS = [0, 90, 200, 380] as const;

/** 화면을 열고, 그 뒤에 나간 쓰기를 `넣기 21`처럼 차례로 적는다. 넣으면 다음에 읽는 자리 목록에도 들어 있다. */
async function openSeats(page: Page, search = ''): Promise<readonly string[]> {
  const writes: string[] = [];
  let occupied = FIRST_OCCUPIED;
  await page.unrouteAll({ behavior: 'wait' });
  await page.route(
    (url) => url.pathname === SEATS_PATH,
    (route) => route.fulfill({ json: seatBoard(occupied, route.request().url()) })
  );
  await page.route(
    (url) => url.pathname === CUSTOMERS_PATH,
    (route) => route.fulfill({ json: customerList(occupied, route.request().url()) })
  );
  await page.route(
    (url) => WRITE_PATH.test(url.pathname),
    async (route) => {
      const request = route.request();
      const [, workspaceId, accountSeatId] = WRITE_PATH.exec(new URL(request.url()).pathname)!;
      if (request.method() === 'POST') {
        writes.push(`넣기 ${workspaceId}`);
        const { areaCodeValueIds, items } = request.postDataJSON() as {
          areaCodeValueIds: string[];
          items: (typeof occupied)[number]['item'][];
        };
        const place = { areaCodeValueId: areaCodeValueIds[0]!, item: items[0]! };
        const at = (seat: (typeof occupied)[number]) =>
          seat.areaCodeValueId === place.areaCodeValueId && seat.item === place.item;
        const accounts = [...(occupied.find(at)?.accounts ?? []), seatAccount(workspaceId!)];
        occupied = [...occupied.filter((seat) => !at(seat)), { ...place, accounts }];
      } else {
        writes.push(`빼기 ${accountSeatId}`);
        occupied = [];
      }
      await route.fulfill({
        json: operatorAccountSeatV1Operations.addOperatorAccountSeats.successResponses[200].schema.parse(
          {
            workspaceId,
            seats: [],
            changes: [],
            changesTruncated: false,
            asOf: '2026-12-20T03:00:00Z'
          }
        )
      });
    }
  );
  // 창은 화면 가운데에 열린다. 이 높이라야 창의 `넣기`가 설 자리에 표의 머리가 아니라 칸이 깔려 두 번 누르기를 잴 수 있다.
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(`/admin/seats${search}`);
  const showEmpty = page.getByRole('switch', { name: '빈 지역도 보기' });
  await hydrated(showEmpty);
  await showEmpty.click();
  await expect(cell(page, '경남 하동군 육류, 고객 없음')).toBeVisible();
  return writes;
}

const cell = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');
const confirm = (page: Page) => page.getByRole('alertdialog');

async function closeDialog(page: Page) {
  await page.waitForTimeout(AFTER_GUARD);
  await dialog(page).getByRole('button', { name: '닫기' }).click();
  await expect(dialog(page)).toBeHidden();
}

/** 창이 열리면 이 단추가 설 자리에 지금 깔려 있는 칸의 한 점이다. 창을 한 번 열어 단추 자리를 재고 닫은 뒤 찾는다. */
async function cellPointUnder(page: Page, button: Locator) {
  // 창이 커지며 열리는 동안에는 단추가 아직 제자리에 있지 않다.
  await page.waitForTimeout(AFTER_GUARD);
  const box = (await button.boundingBox())!;
  await closeDialog(page);
  const point = await page.evaluate(({ x, y, width, height }) => {
    for (let dy = 4; dy < height; dy += 4) {
      for (let dx = 4; dx < width; dx += 4) {
        const under = document.elementFromPoint(x + dx, y + dy)?.closest('button');
        if (under?.getAttribute('aria-label')?.endsWith('고객 없음')) {
          return { x: x + dx, y: y + dy };
        }
      }
    }
    return null;
  }, box);
  expect(point, '창의 단추가 설 자리에 빈 칸이 깔려 있지 않다').not.toBeNull();
  return point!;
}

/** 창의 이 단추가 그 점을 덮고 있는지다. 덮지 않으면 둘째 누름이 아무것도 누르지 않아 검사가 늘 통과한다. */
const covers = (button: Locator, point: { x: number; y: number }) =>
  button.evaluate((node, { x, y }) => node.contains(document.elementFromPoint(x, y)), point);

/**
 * 같은 점을 두 번 누르고, 브라우저가 받은 두 누름의 간격이 두 번 누르기 안인지 돌려준다. 시험 기계가 바쁘면 둘째 누름이 기다린 시간보다 늦게 닿는다.
 * 그때의 누름은 창을 보고 누른 것과 같으므로 부르는 쪽이 화면을 새로 열고 다시 누른다.
 */
async function clickTwice(page: Page, point: { x: number; y: number }, gap: number) {
  const times = await page.evaluateHandle(() => {
    const seen: number[] = [];
    window.addEventListener('click', (event) => seen.push(event.timeStamp), { capture: true });
    return seen;
  });
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(gap);
  await page.mouse.click(point.x, point.y);
  return await times.evaluate(([first, second], limit) => second! - first! < limit, DOUBLE_CLICK);
}

/** 초점이 온 단추에서 Enter를 짧게 여덟 번 누르거나, 1.2초 동안 누르고 있는다. */
const ENTERS = {
  '연달아 누르기': async (page: Page) => {
    for (let count = 0; count < 8; count += 1) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(90);
    }
  },
  '누르고 있기': async (page: Page) => {
    for (let count = 0; count < 30; count += 1) {
      await page.keyboard.down('Enter');
      await page.waitForTimeout(40);
    }
    await page.keyboard.up('Enter');
  }
} as const;

test.describe('빠르게 두 번 누르기', () => {
  for (const { search, button } of [
    { search: '', button: '김가람, 고객 21 넣기' },
    { search: '?customer=7', button: '검사 고객 고객 넣기' }
  ]) {
    test(`칸을 두 번 눌러도 그 자리에 열린 창의 '${button}'는 눌리지 않고, 창을 보고 누르면 한 번만 보낸다`, async ({
      page
    }) => {
      let writes = await openSeats(page, search);
      await cell(page, '경남 거제시 육류, 고객 없음').click();
      const target = dialog(page).getByRole('button', { name: button, exact: true });
      await expect(target).toBeVisible();
      const point = await cellPointUnder(page, target);

      for (const gap of DOUBLE_CLICK_GAPS) {
        while (!(await clickTwice(page, point, gap))) writes = await openSeats(page, search);
        await page.waitForTimeout(300);
        expect(writes, `둘째 누름이 ${gap}ms 뒤에 와서 저장됐다`).toEqual([]);
        expect(await covers(target, point), '둘째 누름이 단추에 닿지 않았다').toBe(true);
        await closeDialog(page);
      }

      // 같은 자리, 같은 단추다. 여기서 보내지 않으면 위의 검사는 아무것도 막지 못한 것이다.
      await page.mouse.click(point.x, point.y);
      await expect(target).toBeVisible();
      await page.waitForTimeout(AFTER_GUARD);
      await page.mouse.dblclick(point.x, point.y);
      await expect.poll(() => writes).toHaveLength(1);
      await page.waitForTimeout(300);
      expect(writes).toEqual([search === '' ? '넣기 21' : '넣기 7']);
    });
  }

  test('넣기를 두 번 눌러 목록이 밀려도 그 자리로 온 다른 고객은 들어가지 않는다', async ({
    page
  }) => {
    for (const gap of [90, 200, 380]) {
      let writes: readonly string[];
      let point: { x: number; y: number };
      do {
        writes = await openSeats(page);
        await cell(page, '경남 김해시 육류, 홍길동').click();
        await page.waitForTimeout(AFTER_GUARD);
        await dialog(page).getByRole('button', { name: '고객 넣기', exact: true }).click();
        const put = dialog(page).getByRole('button', { name: '이든, 고객 22 넣기' });
        const box = (await put.boundingBox())!;
        point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        await page.waitForTimeout(AFTER_GUARD);
      } while (!(await clickTwice(page, point, gap)));
      await expect(dialog(page).getByRole('button', { name: '이든, 고객 22 빼기' })).toBeVisible();
      await page.waitForTimeout(300);
      expect(writes, `둘째 누름이 ${gap}ms 뒤에 와서 다른 고객이 저장됐다`).toEqual(['넣기 22']);

      // 첫 누름이 넣은 고객 한 명만큼 목록이 밀려 지금 그 자리에는 다른 고객의 `넣기`가 있다.
      const moved = await dialog(page)
        .getByRole('button', { name: '김가람, 고객 21 넣기' })
        .boundingBox();
      expect(moved!.y).toBeLessThanOrEqual(point.y);
      expect(moved!.y + moved!.height).toBeGreaterThanOrEqual(point.y);
    }
  });

  test('빼기를 두 번 눌러도 확인 창만 뜨고, 확인 창의 빼기는 두 번 눌러도 한 번만 보낸다', async ({
    page
  }) => {
    const writes = await openSeats(page);
    await cell(page, '경남 김해시 육류, 홍길동').click();
    await page.waitForTimeout(AFTER_GUARD);
    await dialog(page).getByRole('button', { name: '홍길동, 고객 23 빼기' }).dblclick();
    await expect(confirm(page)).toBeVisible();
    await page.waitForTimeout(AFTER_GUARD);
    expect(writes).toEqual([]);

    await confirm(page).getByRole('button', { name: '빼기' }).dblclick();
    await expect(confirm(page)).toBeHidden();
    await page.waitForTimeout(300);
    expect(writes).toEqual(['빼기 823']);
  });
});

test.describe('Enter', () => {
  for (const [how, enter] of Object.entries(ENTERS)) {
    test(`칸에서 ${how}를 해도 창이 열린 채로 남고 아무것도 저장하거나 빼지 않는다`, async ({
      page
    }) => {
      for (const { search, name } of [
        { search: '', name: '경남 거제시 육류, 고객 없음' },
        { search: '', name: '경남 김해시 육류, 홍길동' },
        { search: '?customer=7', name: '경남 거제시 육류, 고객 없음' },
        { search: '?customer=7', name: '경남 김해시 육류, 홍길동' }
      ]) {
        const writes = await openSeats(page, search);
        await cell(page, name).focus();
        await enter(page);
        await page.waitForTimeout(300);
        expect(writes, `${name} ${search}에서 저장됐다`).toEqual([]);
        await expect(dialog(page), `${name} ${search}의 창이 닫혔다`).toBeVisible();
        await expect(confirm(page)).toHaveCount(0);
        // 초점은 창의 단추가 아니라 제목이나 찾는 칸에 있다.
        const focused = await page.evaluate(() => document.activeElement?.tagName);
        expect(['H2', 'INPUT']).toContain(focused);
      }
    });

    test(`창의 넣기에서 ${how}를 해도 그 고객 한 명만 한 번 저장한다`, async ({ page }) => {
      const writes = await openSeats(page);
      await cell(page, '경남 거제시 육류, 고객 없음').click();
      await page.waitForTimeout(AFTER_GUARD);
      await dialog(page).getByRole('button', { name: '이든, 고객 22 넣기' }).focus();
      await enter(page);
      await expect(dialog(page).getByRole('button', { name: '이든, 고객 22 빼기' })).toBeVisible();
      await page.waitForTimeout(300);
      expect(writes).toEqual(['넣기 22']);
    });

    test(`고른 고객의 넣기에서 ${how}를 하면 한 번 저장하고 더 보내지 않는다`, async ({ page }) => {
      const writes = await openSeats(page, '?customer=7');
      await cell(page, '경남 거제시 육류, 고객 없음').click();
      await page.waitForTimeout(AFTER_GUARD);
      await dialog(page).getByRole('button', { name: '검사 고객 고객 넣기' }).focus();
      await enter(page);
      await expect.poll(() => writes).toHaveLength(1);
      await page.waitForTimeout(300);
      expect(writes).toEqual(['넣기 7']);
    });

    test(`빼기에서 ${how}를 해도 확인 없이 빼지 않는다`, async ({ page }) => {
      const writes = await openSeats(page);
      await cell(page, '경남 김해시 육류, 홍길동').click();
      await page.waitForTimeout(AFTER_GUARD);
      await dialog(page).getByRole('button', { name: '홍길동, 고객 23 빼기' }).focus();
      await enter(page);
      await page.waitForTimeout(300);
      expect(writes).toEqual([]);
      // 확인 창이 떠 있거나 그 창의 `닫기`로 돌아와 있다.
      await expect(dialog(page).or(confirm(page))).toBeVisible();
    });
  }
});

test('빼기에서 Enter를 누르고 있어도 그 누름이 뜬 확인 창을 닫지 않는다', async ({ page }) => {
  const writes = await openSeats(page);
  await cell(page, '경남 김해시 육류, 홍길동').click();
  await page.waitForTimeout(AFTER_GUARD);
  await dialog(page).getByRole('button', { name: '홍길동, 고객 23 빼기' }).focus();
  // 보호 시간 0.5초를 넘겨서까지 누르고 있는다. 되풀이한 누름을 받으면 초점이 간 확인 창의 `닫기`가 눌린다.
  const until = Date.now() + 850;
  while (Date.now() < until) {
    await page.keyboard.down('Enter');
    await page.waitForTimeout(40);
  }
  await page.keyboard.up('Enter');
  await expect(confirm(page)).toBeVisible();
  expect(writes).toEqual([]);
});

const unplacedList = (page: Page) => page.getByRole('list', { name: '맡은 지역이 없는 고객' });
const tableTop = (page: Page) =>
  page.getByRole('table').evaluate((table) => table.getBoundingClientRect().top);

test('맡은 지역이 없는 고객은 맨 위의 이름을 누르고 칸을 골라 넣으면 이름이 빠진다', async ({
  page
}) => {
  const writes = await openSeats(page);
  const unplaced = unplacedList(page);
  await expect(unplaced.getByRole('listitem')).toHaveCount(2);
  const kim = unplaced.getByRole('link', { name: '김가람, 맡은 지역 정하기' });
  await kim.click();
  await expect(page).toHaveURL(/\?customer=21$/u);
  await expect(page.getByText('김가람 고객을 넣을 지역과 품목을 고르세요')).toBeVisible();
  await expect(kim).toHaveAttribute('aria-current', 'true');
  // 고객이 바뀌어도 누른 이름은 그대로 있어 키보드로 이어 쓴다. 켜 둔 빈 지역 보기도 남는다.
  await expect(kim).toBeFocused();
  await expect(page.getByRole('switch', { name: '빈 지역도 보기' })).toBeChecked();

  const before = await tableTop(page);
  await cell(page, '경남 김해시 육류, 홍길동').click();
  await page.waitForTimeout(AFTER_GUARD);
  await dialog(page).getByRole('button', { name: '김가람 고객 넣기' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(kim).toBeHidden();
  await expect(unplaced.getByRole('listitem')).toHaveCount(1);
  expect(await tableTop(page)).toBe(before);
  expect(writes).toEqual(['넣기 21']);
});

test('창에서 마지막 고객까지 넣어 맨 위의 이름이 모두 빠져도 표는 움직이지 않는다', async ({
  page
}) => {
  const writes = await openSeats(page);
  await expect(unplacedList(page).getByRole('listitem')).toHaveCount(2);
  const before = await tableTop(page);
  await cell(page, '경남 김해시 육류, 홍길동').click();
  await page.waitForTimeout(AFTER_GUARD);
  await dialog(page).getByRole('button', { name: '고객 넣기', exact: true }).click();
  for (const customer of ['김가람, 고객 21', '이든, 고객 22']) {
    await page.waitForTimeout(AFTER_GUARD);
    await dialog(page)
      .getByRole('button', { name: `${customer} 넣기` })
      .click();
    await expect(dialog(page).getByRole('button', { name: `${customer} 빼기` })).toBeVisible();
  }
  await closeDialog(page);
  await expect(page.getByText('이용 중인 고객은 모두 맡은 지역이 있어요')).toBeVisible();
  expect(await tableTop(page)).toBe(before);
  expect(writes).toEqual(['넣기 21', '넣기 22']);
});

test('이름을 누른 뒤 서버가 늦게 답하는 동안에는 칸이 눌리지 않아 앞 고객을 넣는 창이 열리지 않는다', async ({
  page
}) => {
  const writes = await openSeats(page, '?customer=22');
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route(
    (url) => url.searchParams.has('_rsc') && url.searchParams.get('customer') === '21',
    async (route) => {
      await held;
      await route.continue();
    }
  );
  const gimhae = cell(page, '경남 김해시 육류, 홍길동');
  await gimhae.scrollIntoViewIfNeeded();
  const kim = page.getByRole('link', { name: '김가람, 맡은 지역 정하기' });
  await kim.click();
  // 누른 이름이 곧바로 고른 것으로 보인다. 표는 아직 앞 고객을 들고 있다.
  await expect(kim).toHaveAttribute('aria-current', 'true');
  await expect(page.getByText('이든 고객을 넣을 지역과 품목을 고르세요')).toBeVisible();
  const box = (await gimhae.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(AFTER_GUARD);
  await expect(dialog(page)).toBeHidden();

  answer();
  await expect(page.getByText('김가람 고객을 넣을 지역과 품목을 고르세요')).toBeVisible();
  await gimhae.click();
  await expect(dialog(page).getByRole('button', { name: '김가람 고객 넣기' })).toBeVisible();
  expect(writes).toEqual([]);
});

test('지역마다 그 지역 공고 수와 도의 공통 공고 수를 따로 적고, 어느 폭에서도 가로로 넘치지 않는다', async ({
  page
}) => {
  await openSeats(page);
  for (const width of [390, 1366, 1920]) {
    await page.setViewportSize({ width, height: 768 });
    const head = page.getByRole('rowheader').filter({ hasText: '김해시' });
    await expect(head).toContainText('공고 123건');
    // 시도 칸이 있는 폭에서는 시도 이름 아래에 한 번만 적는다.
    const whole =
      width === 390
        ? head.getByText('경남 공통 공고 35건')
        : page.getByRole('rowheader', { name: /^경남\s*경남 공통 공고 35건$/u });
    await expect(whole).toBeVisible();
    const heads = page.getByRole('rowheader');
    const fit = await heads.evaluateAll((nodes) => ({
      over: nodes.filter((node) => node.scrollWidth > node.clientWidth).length,
      page: document.documentElement.scrollWidth > document.documentElement.clientWidth
    }));
    expect(fit, `폭 ${width}에서 넘친다`).toEqual({ over: 0, page: false });
  }
});
