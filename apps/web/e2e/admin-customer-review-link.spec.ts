/**
 * @module 책임: 운영 고객 한 명 화면(`/admin/customers/7`)을 브라우저에서 검사한다 — 칸을 넘은 계정의 띠와 사업장 칸, 고른 사업장의 `성적 보기`가
 * 옛 성적 화면(`/review?firm=`)이 아니라 운영 업체 성적 자리로 가는지, 업체와 이어지지 않은 사업장에는 그 링크가 없는지, 연락받을 사람의
 * 이름이 번호와 함께 보이는지, 맡은 지역이 그 고객을 고른 자리 화면으로 가는지, 사업장을 삭제한 알림이 보이는 자리에서 초점을 받는지(#1176, #1090, #1445, #1600, #1683). 고객과 이용권은 fixture 서버의 합성 표본이다.
 */
import { expect, test } from '@playwright/test';

import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

test('사업장 칸을 고르면 오른쪽이 그 사업장으로 바뀌고 업체와 이어진 사업장에서만 성적 보기로 업체의 운영 성적 화면이 열린다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/admin/customers/7');
  const tiles = page.getByRole('group', { name: '사업장', exact: true });
  const linked = tiles.getByRole('button', { name: /^가나식품/u });
  const link = page.getByRole('link', { name: '성적 보기, 가나식품' });
  await expect(linked).toHaveAttribute('aria-pressed', 'true');
  await expect(link).toHaveAttribute('href', '/admin/firms/7701/review');

  // 화면이 붙은 뒤에 눌러야 고른 칸이 바뀐다.
  await expect(async () => {
    await tiles.getByRole('button', { name: /^대성식자재유통센터/u }).click();
    await expect(page.getByRole('heading', { name: '대성식자재유통센터' })).toBeVisible({
      timeout: 1_000
    });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByRole('link', { name: /^성적 보기/u })).toHaveCount(0);

  await linked.click();
  await link.click();
  // 개발 서버는 성적 화면을 이 누름에서 처음 컴파일할 수 있어 이동만 오래 기다린다.
  await expect(page).toHaveURL(/\/admin\/firms\/7701\/review$/u, { timeout: 30_000 });
  await expect(page.locator('[data-slot="review-firm"]')).toContainText('가나식품');
});

test('칸을 넘은 계정은 몇 곳이 넘었는지와 넘은 사업장을 말하고, 좁은 창과 넓은 창에서 가로로 넘치지 않는다', async ({
  page
}) => {
  for (const width of [390, 1366, 1920]) {
    await page.setViewportSize({ width, height: 768 });
    await page.goto('/admin/customers/7');
    await expect(page.getByText('3/2', { exact: true })).toBeVisible();
    await expect(page.getByText('1곳 초과')).toBeVisible();
    await expect(page.getByRole('button', { name: '칸 늘리기, 2곳에서 3곳으로' })).toBeVisible();
    await expect(
      page.getByRole('button', { name: /^대성식자재유통센터\s*초과/u }),
      `폭 ${width}에서 넘은 사업장 칸을 못 찾음`
    ).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow, `폭 ${width}에서 화면이 가로로 넘친다`).toBeLessThanOrEqual(0);
  }
});

test('글꼴이 오기 전과 온 뒤의 계정 띠 높이가 같아 아래 화면이 밀리지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const band = page.getByRole('region', { name: '계정과 사업장 칸' });
  const heightOf = async () => {
    await page.goto('/admin/customers/7');
    await page.evaluate(() => document.fonts.ready);
    return (await band.boundingBox())?.height;
  };
  await page.route('**/*.woff2', (route) => route.abort());
  const before = await heightOf();
  await page.unroute('**/*.woff2');
  expect(before).toBeGreaterThan(0);
  expect(await heightOf()).toBe(before);
});

test('운영자는 연락받을 번호 옆에서 전화할 사람의 이름을 본다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/admin/customers/7');
  const call = page.getByRole('link', { name: '홍길동 010-0000-0000 전화 걸기' });
  await expect(call).toBeVisible();
  await expect(call).toHaveAttribute('href', 'tel:010-0000-0000');
});

test('맡은 지역은 지역마다 한 줄이고, 줄과 지역 정하기는 그 고객을 고른 자리 화면으로 간다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/admin/customers/7');
  const board = page.getByRole('region', { name: '맡은 지역 1곳' });
  await expect(board.getByRole('link', { name: '경남 김해시 육류, 가금류' })).toHaveAttribute(
    'href',
    '/admin/seats?customer=7&area=915653'
  );
  await expect(board.getByRole('link', { name: '맡은 지역 정하기' })).toHaveAttribute(
    'href',
    '/admin/seats?customer=7'
  );
});

test('사업장 삭제는 확인 창에서 한 번 더 묻고, 삭제한 알림이 머리에 가리지 않은 채 초점을 받는다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/admin/customers/7');
  // fixture 서버는 삭제를 기억하지 않는다. 삭제한 뒤의 답만 지금 고객으로 대신한다.
  let sent = 0;
  await page.route('**/customers/7/businesses/*', async (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback();
    sent += 1;
    const customer = await page.request.get(
      route
        .request()
        .url()
        .replace(/\/businesses\/.*$/u, '')
    );
    return route.fulfill({ json: await customer.json() });
  });
  // 확인 창이 열리면 뒤의 제목은 접근성 나무에서 숨는다. 그래도 자리를 잰다.
  const heading = page.getByRole('heading', { name: '사업장', exact: true, includeHidden: true });
  const remove = page.getByRole('button', { name: /^사업장 삭제, /u });
  const confirm = page.getByRole('alertdialog');
  // 화면이 붙은 뒤에 눌러야 창이 열린다.
  await expect(async () => {
    await remove.click();
    await expect(confirm).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);
  await expect(remove).toBeFocused();
  expect(sent).toBe(0);

  // 삭제 단추까지 내려온 화면에서는 제목 줄이 붙박이 머리(64px) 뒤에 걸친다.
  await heading.evaluate((element) => {
    window.scrollBy(0, element.getBoundingClientRect().top - 20);
  });
  await remove.click();
  await page.waitForTimeout(600);
  const top = await heading.evaluate((element) => element.getBoundingClientRect().top);
  expect(top).toBeGreaterThan(0);
  expect(top).toBeLessThan(40);
  await confirm.getByRole('button', { name: '삭제' }).dblclick();
  const notice = page.getByText(/^\d{3}-\d{2}-\d{5} 사업장을 삭제했어요$/u);
  await expect(notice).toBeFocused();
  await expect(confirm).toHaveCount(0);
  const covered = await notice.evaluate((element) => {
    const { left, top, height } = element.getBoundingClientRect();
    return !element.contains(document.elementFromPoint(left + 4, top + height / 2));
  });
  expect(covered).toBe(false);
  expect(sent).toBe(1);
});
