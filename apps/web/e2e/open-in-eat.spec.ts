/**
 * @module 책임: `eaT에서 열기`(#1438)의 네 상태(확장 있음, 확장 없음, 연결한 적 있는데 답이 없음, 휴대폰과 다른 브라우저)를 단추가 있는 네 자리에서 눌러 본다. 말풍선의 자판과
 * 초점, 확장을 추가하고 돌아온 때, 상태가 바뀌어도 단추의 자리와 폭이 그대로인지 함께 본다.
 */
import { expect, test, type Locator } from '@playwright/test';

import {
  addExtension,
  bubble,
  buttonIn,
  clipboardOf,
  connectedBefore,
  heardBy,
  PLACES,
  stayInside,
  withExtension
} from './support/open-in-eat';
import { openWork, rows } from './support/work/work-page';

test.use({ viewport: { width: 1366, height: 633 } });
test.beforeEach(({ page }) => stayInside(page));

const places = Object.entries(PLACES);
const PHONE =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0';

const way = (button: Locator, kind: string) => expect(button).toHaveAttribute('data-way', kind);

for (const [place, open] of places) {
  test(`${place}: 확장이 있으면 누를 때만 그 공고를 열어 달라고 하고 새 창은 열지 않는다`, async ({
    page
  }) => {
    await withExtension(page);
    const button = await open(page);
    await way(button, 'notice');
    // 개발 서버의 Strict Mode가 구독을 두 번 걸어 물음도 두 번 온다. 몇 번 묻는지는 단위 시험이 보고, 여기서는 누르기 전에 공고를 열어 달라고 하지 않는 것만 본다.
    expect(new Set((await heardBy(page)).map(({ type }) => type))).toEqual(
      new Set(['eatbid:presence'])
    );
    await button.click();
    await expect
      .poll(async () => (await heardBy(page)).at(-1))
      .toEqual({
        type: 'eatbid:open-notice',
        externalBidId: expect.stringMatching(/^9\d{10,11}$/)
      });
    await expect(button).toHaveAccessibleName(/^eaT에서 열기 \(.+\)$/);
    await expect(bubble(page)).toHaveCount(0);
    expect(page.context().pages()).toHaveLength(1);
  });

  test(`${place}: 확장이 없으면 말풍선이 뜨고, 확장을 추가하고 돌아오면 새로고침 없이 바뀐다`, async ({
    page
  }) => {
    const button = await open(page);
    await way(button, 'install');
    await expect(button).toHaveAccessibleName(/^eaT에서 열기, 확장 필요 \(.+\)$/);
    const before = await button.boundingBox();
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(bubble(page)).toBeInViewport({ ratio: 1 });
    await expect(bubble(page)).toHaveAccessibleName(
      '크롬 확장을 추가하면 이 공고를 바로 열 수 있어요'
    );
    await expect(bubble(page).getByRole('link', { name: '크롬에 추가' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(bubble(page)).toHaveCount(0);
    await expect(button).toBeFocused();

    await page.keyboard.press('Enter');
    const [store] = await Promise.all([
      page.waitForEvent('popup'),
      bubble(page).getByRole('link', { name: '크롬에 추가' }).click()
    ]);
    expect(store.url()).toContain('chromewebstore.google.com');
    await store.close();
    await addExtension(page);
    await way(button, 'notice');
    await expect(bubble(page)).toHaveText('확장을 추가했어요');
    await expect(button).toBeFocused();
    expect(await button.boundingBox()).toEqual(before);
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await heardBy(page)).at(-1)?.type).toBe('eatbid:open-notice');
    await expect(bubble(page)).toHaveCount(0);
  });

  test(`${place}: 연결한 적이 있으면 확장이 답하지 않아도 공고번호를 복사하고 eaT 첫 화면을 연다`, async ({
    page
  }) => {
    await connectedBefore(page);
    const button = await open(page);
    await expect(button).toHaveAccessibleName(/^eaT에서 열기, 첫 화면이 새 창으로 열림 \(.+\)$/);
    await way(button, 'front');
    const [eat] = await Promise.all([page.waitForEvent('popup'), button.click()]);
    expect(eat.url()).toBe('https://ns.eat.co.kr/NeaT/eats/index.html');
    await page.bringToFront();
    await expect(bubble(page)).toHaveAccessibleName('공고번호를 복사했어요');
    const copied = await clipboardOf(page);
    expect(copied).not.toBe('');
    await expect(bubble(page)).toContainText(copied);
    await page.keyboard.press('Escape');
    await expect(bubble(page)).toHaveCount(0);
    await expect(button).toBeFocused();
  });
}

test('확장이 공고를 열지 못하면 공고번호로 찾게 안내한다', async ({ page }) => {
  await withExtension(page, { open: { ok: false, reason: 'not-shown' } });
  const button = await PLACES['넣을 공고 칸'](page);
  await way(button, 'notice');
  await button.click();
  await expect(bubble(page)).toHaveAccessibleName('이 공고를 열지 못했어요');
  await bubble(page).getByRole('button', { name: '공고번호 복사' }).click();
  await expect(bubble(page)).toContainText(await clipboardOf(page));
  await expect(bubble(page).getByRole('button', { name: '공고번호 복사됨' })).toBeFocused();
});

test('열지 못했다는 말풍선이 떠 있을 때 다시 누르면 한 번 더 열어 달라고 한다', async ({
  page
}) => {
  await withExtension(page, { open: { ok: false, reason: 'not-shown' } });
  const button = await PLACES['공고 상세 머리'](page);
  await way(button, 'notice');
  const asked = async () =>
    (await heardBy(page)).filter(({ type }) => type === 'eatbid:open-notice').length;
  await button.click();
  await expect(bubble(page)).toHaveAccessibleName('이 공고를 열지 못했어요');
  await button.click({ delay: 600 });
  await expect.poll(asked).toBe(2);
  await expect(bubble(page)).toHaveAccessibleName('이 공고를 열지 못했어요');
});

test('좁은 창의 목록 줄은 글자 없이 그림으로 확장 필요와 여는 중을 보인다', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 633 });
  const button = await PLACES['운영자 목록 줄'](page);
  await way(button, 'install');
  await expect(button).toHaveAccessibleName(/확장 필요/);
  const icon = button.locator('svg');
  const shape = () => icon.evaluate((svg) => svg.innerHTML);
  const puzzle = await shape();
  await expect(icon).toBeVisible();
  await expect(button.locator('[data-slot="open-in-eat-words"]')).toBeHidden();
  await addExtension(page, { open: null });
  await way(button, 'notice');
  const open = await shape();
  expect(open).not.toBe(puzzle);
  await button.click();
  await expect(button).toHaveAccessibleName(/^여는 중…/);
  expect(await shape()).not.toBe(open);
});

test('여는 동안에도 단추의 자리와 폭이 그대로다', async ({ page }) => {
  await withExtension(page, { open: null });
  for (const [place, open] of places) {
    const button = await open(page);
    await way(button, 'notice');
    const before = await button.boundingBox();
    await button.click();
    await expect(button).toHaveText('여는 중…');
    expect(await button.boundingBox(), place).toEqual(before);
  }
});

for (const [name, userAgent, viewport] of [
  ['휴대폰', PHONE, { width: 390, height: 664 }],
  ['파이어폭스', FIREFOX, { width: 1366, height: 633 }]
] as const)
  test.describe(name, () => {
    test.use({ userAgent, viewport });

    test(`${name}에서는 공고번호를 복사하고 PC 크롬에서 열 수 있다고 알린다`, async ({ page }) => {
      const button = await PLACES['공고 상세 머리'](page);
      await expect(button).toHaveText('공고번호 복사');
      await button.click();
      await expect(bubble(page)).toBeInViewport({ ratio: 1 });
      await expect(bubble(page)).toHaveAccessibleName('PC 크롬에서는 이 공고를 바로 열 수 있어요');
      await expect(bubble(page)).toContainText(await clipboardOf(page));
      expect(page.context().pages()).toHaveLength(1);
      await page.keyboard.press('Escape');
      await expect(button).toBeFocused();
    });
  });

test.describe('휴대폰의 아래 판', () => {
  test.use({ userAgent: PHONE, viewport: { width: 390, height: 664 } });

  test('말풍선은 판 위에 다 보이고, Esc는 말풍선만 닫고 판은 남긴다', async ({ page }) => {
    await openWork(page);
    const opener = rows(page).nth(1).locator('[data-notice]');
    await opener.click();
    const sheet = page.getByRole('dialog', { name: await opener.innerText() });
    const button = buttonIn(sheet);
    await button.click();
    await expect(bubble(page)).toBeInViewport({ ratio: 1 });
    await expect(bubble(page).getByRole('button', { name: '공고번호 복사됨' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(bubble(page)).toHaveCount(0);
    await expect(sheet).toBeVisible();
    await expect(button).toBeFocused();
  });
});
