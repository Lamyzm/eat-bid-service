/**
 * @module 책임: 내 계정(`/account`, #1250)의 칸 여닫기, 사업장 추가와 삭제, 연락받을 번호 저장, 준비 단계와 계정 단추의 점, 이용권·확장 상태마다의 글을 실제
 * 브라우저에서 확인한다. 쓰는 시험은 꼬리가 다른 계정을 따로 쓴다.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  ACCOUNT_TILES,
  accountReady,
  addBusiness,
  businessNumber,
  businessTable,
  openAccount,
  setupSteps,
  tile,
  tileToggle
} from './support/account/account-page';
import { settled, tileBoxes } from './support/home/home-page';

test.use({ viewport: { width: 1366, height: 633 } });

/** 검증번호를 통과하는 지어낸 번호다. */
const NEW_NUMBER = '9000000035';
const NEW_NUMBER_TEXT = '900-00-00035';
const SETUP_DOT = '내 계정에 할 일이 있어요';

const rowOf = (page: Page, text: string) =>
  businessTable(page).getByRole('row').filter({ hasText: text });
/** 계정 단추의 점은 단추의 설명으로 읽힌다. */
const accountButton = (page: Page) => page.getByRole('button', { name: '계정 메뉴' });

test('칸을 누르면 그 자리에서 펼쳐지고 Esc를 누르면 다섯 칸이 같은 자리로 돌아온다', async ({
  page
}) => {
  await openAccount(page);
  const before = await tileBoxes(page);
  expect(before).toHaveLength(ACCOUNT_TILES.length);
  for (const { id, name } of ACCOUNT_TILES) {
    await expect(tile(page, id).getByRole('heading', { level: 2, name })).toBeVisible();
    const opener = tileToggle(page, id);
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(tile(page, id)).toHaveAttribute('data-expanded');
    await expect(page).toHaveURL(new RegExp(`open=${id}`));
    await accountReady(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-expanded]')).toHaveCount(0);
    await settled(page);
    expect(await tileBoxes(page), id).toEqual(before);
    await expect(opener, `${id} 초점`).toBeFocused();
  }
});

test('주소로 연 칸은 펼친 채로 서고 다른 칸으로 옮겨도 뒤로 가기 한 번에 닫힌다', async ({
  page
}) => {
  await openAccount(page, { search: '?open=pass' });
  await expect(tile(page, 'pass')).toHaveAttribute('data-expanded');
  await openAccount(page);
  await tileToggle(page, 'pass').click();
  await expect(page).toHaveURL(/open=pass/);
  await tileToggle(page, 'help').click();
  await expect(tile(page, 'help')).toHaveAttribute('data-expanded');
  await expect(page).toHaveURL(/open=help/);
  await page.goBack();
  await expect(page.locator('[data-expanded]')).toHaveCount(0);
  await expect(page).toHaveURL(/\/account$/);
});

test('사업장 칸은 등록한 수와 사업장마다의 지난 1년 성적·확장 연결을 접은 채로도 보인다', async ({
  page
}) => {
  await openAccount(page, { account: '3-part' });
  const board = tile(page, 'biz');
  await expect(board.locator('[data-slot="tile-number"]')).toHaveText('3곳');
  const lines = board.getByRole('listitem');
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(0)).toContainText(/넣은 공고 [\d,]+\s*낙찰 \d+\s*크롬 확장 연결됨 12-15/);
  await expect(lines.nth(1)).toContainText('크롬 확장 연결 전');
  // 펼친 표의 숫자도 같다.
  const face = await lines.allInnerTexts();
  await tileToggle(page, 'biz').click();
  await accountReady(page);
  const table = businessTable(page).getByRole('row');
  await expect(table).toHaveCount(4);
  for (const [index, line] of face.entries()) {
    const [entered, won] = [...line.matchAll(/(?:공고|낙찰)\s*([\d,]+)/g)].map(
      ([, count]) => count!
    );
    const cells = table.nth(index + 1).getByRole('cell');
    await expect(cells.nth(0)).toHaveText(entered!);
    await expect(cells.nth(1)).toHaveText(won!);
  }
});

test('사업장이 없으면 접은 칸에서 바로 추가하고 준비 단계가 다음으로 넘어간다', async ({
  page
}) => {
  await openAccount(page, { account: '0-new-first' });
  const steps = setupSteps(page).getByRole('listitem');
  await expect(steps).toHaveText([/사업장, 지금 할 일/, /이용권, 아직/, /크롬 확장, 아직/]);
  await businessNumber(page).fill('900-00-00035');
  await page.keyboard.press('Enter');
  await expect(tile(page, 'biz').locator('[data-slot="tile-number"]')).toHaveText('1곳');
  await expect(tile(page, 'biz').getByRole('status')).toHaveText(
    `${NEW_NUMBER_TEXT} 사업장을 등록했어요`
  );
  await expect(tileToggle(page, 'biz')).toBeFocused();
  // 이용권이 없는 동안에는 신청이 어디까지 갔는지 볼 길이 접은 칸과 펼친 칸에 모두 있다(#1428).
  const application = tile(page, 'biz').getByRole('link', { name: '신청 상태 보기' });
  await expect(application).toHaveAttribute('href', '/login/received');
  await tileToggle(page, 'biz').click();
  await expect(tile(page, 'biz')).toHaveAttribute('data-expanded');
  await expect(application).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tile(page, 'biz')).not.toHaveAttribute('data-expanded');
  await expect(steps).toHaveText([/사업장, 끝남/, /이용권, 지금 할 일/, /크롬 확장, 아직/]);
  await steps.nth(1).getByRole('button').click();
  await expect(tile(page, 'pass')).toHaveAttribute('data-expanded');
});

test('번호가 틀리면 보내기 전에 까닭을 말하고, 이미 등록한 번호는 서버의 답으로 말한다', async ({
  page
}) => {
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') writes.push(request.url());
  });
  await openAccount(page, { account: '1-usual-again', search: '?open=biz' });
  const submit = addBusiness(page);
  const place = await submit.boundingBox();
  expect(place).not.toBeNull();
  await submit.click();
  await expect(businessNumber(page)).toHaveAccessibleDescription(/숫자 10자리를 모두 적어 주세요/);
  await expect(businessNumber(page)).toBeFocused();
  expect(await submit.boundingBox(), '오류 글이 떠도 단추 자리').toEqual(place);
  await businessNumber(page).fill('9000000036');
  await submit.click();
  await expect(businessNumber(page)).toHaveAccessibleDescription(
    /사업자등록번호를 다시 확인해 주세요/
  );
  expect(writes).toEqual([]);

  await businessNumber(page).fill(NEW_NUMBER);
  await submit.click();
  await expect(rowOf(page, NEW_NUMBER_TEXT)).toHaveCount(1);
  await expect(businessNumber(page)).toHaveValue('');
  await businessNumber(page).fill(NEW_NUMBER);
  await submit.click();
  await expect(
    tile(page, 'biz').getByRole('alert').filter({ hasText: '이미 등록된 사업장' })
  ).toBeVisible();
  await expect(rowOf(page, NEW_NUMBER_TEXT)).toHaveCount(1);
});

test('확장이 넘긴 번호는 펼친 칸에 서고, 등록하면 비워져 다시 서지 않는다', async ({ page }) => {
  await openAccount(page, {
    account: '1-usual-linked',
    search: `#business-number=${NEW_NUMBER}`
  });
  await expect(tile(page, 'biz')).toHaveAttribute('data-expanded');
  await expect(businessNumber(page)).toHaveValue(NEW_NUMBER_TEXT);
  await addBusiness(page).click();
  await expect(rowOf(page, NEW_NUMBER_TEXT)).toHaveCount(1);
  await expect(businessNumber(page)).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-expanded]')).toHaveCount(0);
  await tileToggle(page, 'biz').click();
  await expect(businessNumber(page)).toHaveValue('');
});

/** 두 번 누르기로 보는 시간이다. 창이 열린 뒤 이만큼은 창의 단추를 받지 않는다. */
const AFTER_GUARD = 600;
const deleteConfirm = (page: Page) => page.getByRole('alertdialog');
/** 창이 열리면 뒤의 표가 읽기 도구에서 숨으므로 숨은 줄까지 찾는다. */
const rowsBehind = (page: Page) =>
  page
    .getByRole('table', { name: '등록한 사업장', includeHidden: true })
    .getByRole('row', { includeHidden: true });
/** 지우는 요청이 몇 번 나갔는지 센다. */
function countDeletes(page: Page): string[] {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'DELETE') sent.push(request.url());
  });
  return sent;
}

test('삭제는 확인 창에서 한 번 더 누를 때만 지우고, 창이 여닫혀도 표가 밀리지 않으며 그 줄만 사라진다', async ({
  page
}) => {
  const sent = countDeletes(page);
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 664 });
    await openAccount(page, { account: `3-usual-out${width}`, search: '?open=biz' });
    const rows = businessTable(page).getByRole('row');
    await expect(rows).toHaveCount(4);
    const name = await rows.nth(2).getByRole('rowheader').getByRole('link').innerText();
    const button = rows.nth(2).getByRole('button');
    await expect(button).toHaveAccessibleName(`${name} 삭제`);
    await expect(button).toBeInViewport({ ratio: 1 });
    const place = () =>
      rowsBehind(page)
        .nth(2)
        .evaluate((row) => row.getBoundingClientRect().toJSON());
    const before = await place();
    const confirm = deleteConfirm(page);

    await button.click();
    await expect(confirm).toHaveAccessibleName(`${name} 삭제`);
    await expect(confirm).toHaveAccessibleDescription(
      /^\d{3}-\d{2}-\d{5}.*다시 등록할 수 있어요\.$/
    );
    // 시트는 높이가 소수라 아래 모서리가 반 픽셀 걸친다.
    await expect(confirm).toBeInViewport({ ratio: 0.99 });
    expect(await place(), `${width} 창이 열린 표 자리`).toEqual(before);
    await page.waitForTimeout(AFTER_GUARD);
    await confirm.getByRole('button', { name: '취소' }).click();
    await expect(confirm).toHaveCount(0);
    expect(await place(), `${width} 창이 닫힌 표 자리`).toEqual(before);
    await expect(button).toBeFocused();

    // 이어진 두 번 누름은 창까지만 간다. Esc는 칸을 닫지 않고 창만 닫는다.
    await button.dblclick();
    await expect(confirm).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(confirm).toHaveCount(0);
    await expect(button).toBeFocused();
    await expect(tile(page, 'biz')).toHaveAttribute('data-expanded');
    await expect(rows).toHaveCount(4);
    expect(sent).toHaveLength(0);

    await button.click();
    await page.waitForTimeout(AFTER_GUARD);
    await confirm.getByRole('button', { name: '삭제' }).dblclick();
    await expect(rows).toHaveCount(3);
    await expect(rowOf(page, name)).toHaveCount(0);
    await expect(page.getByText(/^\d{3}-\d{2}-\d{5} 사업장을 삭제했어요$/)).toBeFocused();
    // 올라온 다음 줄은 묻지 않는다.
    await page.waitForTimeout(300);
    await expect(confirm).toHaveCount(0);
    expect(sent.splice(0), `${width} 삭제 요청`).toHaveLength(1);
  }
});

test('막 열린 창의 삭제 자리를 이어 누르거나 Enter를 누르고 있어도 지우지 않는다', async ({
  page
}) => {
  const sent = countDeletes(page);
  await openAccount(page, { account: '3-usual-hold', search: '?open=biz' });
  const button = businessTable(page).getByRole('row').nth(1).getByRole('button');
  const confirm = deleteConfirm(page);
  await button.click();
  await confirm.getByRole('button', { name: '삭제' }).click({ force: true });
  await page.waitForTimeout(AFTER_GUARD);
  await expect(confirm).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);

  await button.focus();
  // 보호 시간을 넘겨서까지 누르고 있는다. 되풀이한 누름을 받으면 초점이 간 `취소`가 눌려 창이 닫힌다.
  const until = Date.now() + 850;
  while (Date.now() < until) {
    await page.keyboard.down('Enter');
    await page.waitForTimeout(40);
  }
  await page.keyboard.up('Enter');
  await expect(confirm).toBeVisible();
  expect(sent).toHaveLength(0);
});

test('삭제하는 중에는 Esc·취소·바깥 누르기로 닫히지 않고, 실패하면 창에서 말하며 다시 눌러 지운다', async ({
  page
}) => {
  const sent = countDeletes(page);
  await openAccount(page, { account: '3-usual-outfail', search: '?open=biz' });
  let answer = () => {};
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  let isBroken = true;
  await page.route('**/api/**', async (route) => {
    if (route.request().method() !== 'DELETE' || !isBroken) return route.fallback();
    await held;
    return route.abort();
  });
  const rows = businessTable(page).getByRole('row');
  const confirm = deleteConfirm(page);
  await rows.nth(1).getByRole('button').click();
  await page.waitForTimeout(AFTER_GUARD);
  const remove = confirm.getByRole('button', { name: '삭제' });
  await remove.press('Enter');
  await expect(confirm.getByRole('status')).toHaveText('삭제하는 중…');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await confirm.getByRole('button', { name: '취소' }).click();
  await page.mouse.click(5, 5);
  await page.waitForTimeout(300);
  await expect(confirm).toBeVisible();
  await expect(tile(page, 'biz')).toHaveAttribute('data-expanded');
  expect(sent).toHaveLength(1);

  answer();
  await expect(confirm.getByRole('alert')).toHaveText('삭제하지 못했어요. 다시 시도해 주세요.');
  await expect(rowsBehind(page)).toHaveCount(4);
  isBroken = false;
  await remove.click();
  await expect(rows).toHaveCount(3);
  await expect(confirm).toHaveCount(0);
  await expect(page.getByText(/사업장을 삭제했어요$/)).toBeFocused();
  expect(sent).toHaveLength(2);
});

test('마지막 사업장을 삭제하면 빈 표에서도 결과 글이 초점을 받는다', async ({ page }) => {
  await openAccount(page, { account: '1-usual-last', search: '?open=biz' });
  await businessTable(page).getByRole('row').nth(1).getByRole('button').click();
  await page.waitForTimeout(AFTER_GUARD);
  await deleteConfirm(page).getByRole('button', { name: '삭제' }).click();
  await expect(page.getByText('아직 등록한 사업장이 없어요')).toBeVisible();
  await expect(deleteConfirm(page)).toHaveCount(0);
  await expect(page.getByText(/^\d{3}-\d{2}-\d{5} 사업장을 삭제했어요$/)).toBeFocused();
});

test('연락받을 번호를 적으면 접은 칸과 다시 연 화면에 남는다', async ({ page }) => {
  await openAccount(page, { account: '1-usual-phone', search: '?open=me' });
  const phone = page.getByLabel('연락받을 번호');
  await phone.fill('123');
  await page.getByRole('button', { name: '번호 적기' }).click();
  await expect(phone).toHaveAttribute('aria-invalid', 'true');
  await phone.fill('01000005678');
  await page.getByRole('button', { name: '번호 적기' }).click();
  await expect(
    tile(page, 'me').getByRole('status').filter({ hasText: '저장했어요' })
  ).toBeVisible();
  await expect(page.getByRole('button', { name: '번호 바꾸기' })).toBeVisible();
  await page.goto('/account');
  await accountReady(page);
  await expect(tile(page, 'me').getByRole('definition')).toHaveText('010-0000-5678');
});

test('화면 모드를 고르면 바로 바뀌고 새로 열어도 남는다', async ({ page }) => {
  await openAccount(page, { search: '?open=me' });
  const modes = page.getByRole('group', { name: '화면 모드' });
  await modes.getByRole('button', { name: '다크 모드' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await accountReady(page);
  await expect(modes.getByRole('button', { name: '다크 모드' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await modes.getByRole('button', { name: '라이트 모드' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
});

test('준비가 끝난 계정에는 준비 단계와 계정 단추의 점이 없고, 남은 계정에는 둘 다 있다', async ({
  page
}) => {
  await openAccount(page, { account: '3' });
  await expect(setupSteps(page)).toHaveCount(0);
  await expect(accountButton(page)).not.toHaveAccessibleDescription(SETUP_DOT);
  for (const account of ['3-nopass', '3-off', '3-ended']) {
    await openAccount(page, { account });
    await expect(setupSteps(page), account).toBeVisible();
    await expect(accountButton(page), account).toHaveAccessibleDescription(SETUP_DOT);
  }
});

test('이용권 칸은 남은 날과 만료일을, 없으면 문의 전화를 말한다', async ({ page }) => {
  await openAccount(page, { account: '3' });
  const pass = tile(page, 'pass');
  await expect(pass.locator('[data-slot="tile-number"]')).toHaveText('97일');
  await expect(pass).toContainText(/만료일 \d{4}-\d{2}-\d{2}/);
  await openAccount(page, { account: '3-nopass' });
  await expect(pass.locator('[data-slot="tile-number"]')).toHaveText('없음');
  await expect(pass.getByRole('link', { name: '010-0000-1234' })).toHaveAttribute(
    'href',
    'tel:010-0000-1234'
  );
  await expect(pass).toContainText('평일 09:00~18:00');
  // 운영 설정에 문의 전화가 없으면 줄을 비운 채로 두지 않는다.
  await openAccount(page, { account: '3-bare' });
  await expect(page.getByText('문의 전화')).toHaveCount(0);
});

test('입금 계좌는 운영 설정에 있고 이용 중일 때만 펼친 이용권 칸에 선다', async ({ page }) => {
  await openAccount(page, { account: '1-bank', search: '?open=pass' });
  await expect(tile(page, 'pass')).toContainText('가온은행 000-00-000000');
  await openAccount(page, { account: '1', search: '?open=pass' });
  await expect(
    page.getByRole('table', { name: '이용권이 있을 때와 없을 때' }).getByRole('row').first()
  ).toBeVisible();
  await expect(tile(page, 'pass')).not.toContainText('입금 계좌');
});

test('이용권도 문의 번호도 없으면 전화하라는 말 대신 이용권 칸에서 바로 번호를 남긴다', async ({
  page
}) => {
  await openAccount(page, { account: '1-unreachable-leave', search: '?open=pass' });
  const pass = tile(page, 'pass');
  await expect(pass).toContainText('번호를 남겨 주시면 전화드릴게요');
  await expect(pass).not.toContainText('입금 계좌');
  await pass.getByLabel('연락받을 번호').fill('01000005678');
  await pass.getByRole('button', { name: '번호 적기' }).click();
  await expect(pass.getByText('저장했어요')).toBeVisible();
  await expect(pass).toContainText('남겨 주신 번호로 전화드릴게요');
  // 다시 열면 적어 둔 번호만 보인다.
  await page.reload();
  await accountReady(page);
  await expect(pass.getByRole('definition')).toHaveText('010-0000-5678');
  await expect(pass.getByLabel('연락받을 번호')).toHaveCount(0);
});

test('도움말은 주제를 고르면 답이 그 자리에서 바뀐다', async ({ page }) => {
  await openAccount(page, { search: '?open=help' });
  const topics = page.getByRole('group', { name: '도움말 주제' }).getByRole('button');
  await expect(topics).toHaveCount(5);
  const answer = tile(page, 'help').getByRole('heading', { level: 3 });
  for (const topic of await topics.all()) {
    await topic.click();
    await expect(topic).toHaveAttribute('aria-pressed', 'true');
    await expect(answer).toHaveText(await topic.innerText());
  }
});

test('휴대폰에서도 도움말 주제 다섯과 사용 설명서로 가는 길이 잘리지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAccount(page, { search: '?open=help' });
  const topics = page.getByRole('group', { name: '도움말 주제' }).getByRole('button');
  await expect(topics).toHaveCount(5);
  for (const topic of await topics.all()) await expect(topic).toBeInViewport({ ratio: 1 });
  const guide = tile(page, 'help').getByRole('link', { name: '사용 설명서 보기' });
  await expect(guide).toBeInViewport({ ratio: 1 });
  await expect(guide).toHaveAttribute('href', '/guide');
});

test('읽지 못한 칸만 다시 시도를 내고 로그인과 도움말은 그대로 쓴다', async ({ page }) => {
  await openAccount(page, { account: '3-down' });
  for (const id of ['biz', 'ext', 'pass'] as const)
    await expect(tile(page, id).getByRole('button', { name: '다시 시도' })).toBeVisible();
  await expect(tile(page, 'me')).toContainText('구글 계정');
  await tileToggle(page, 'help').click();
  await expect(page.getByRole('group', { name: '도움말 주제' })).toBeVisible();
});

test('펼친 칸의 코드는 화면을 다 그린 뒤에 받고, 접은 동안에는 그리지 않는다', async ({ page }) => {
  await openAccount(page);
  await expect(page.locator('[data-slot="tile-full"]')).toHaveCount(0);
  await expect(page.getByRole('table')).toHaveCount(0);
});
