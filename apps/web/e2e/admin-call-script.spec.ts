/**
 * @module 책임: 통화 대본(`/admin/firms/script`)을 고쳐 저장하면 보는 종이와 통화 화면에 같은 글이 서는지, 두 담당자가 함께 고칠 때 한쪽 글이 말없이
 * 사라지지 않는지, 인쇄하면 A4 두 쪽인지 브라우저에서 검사한다(#1693).
 *
 * 대본의 글은 모두 지어낸 fixture다.
 */
import { operatorCallScriptV1Operations } from '@eatbid/contracts/api/v1/operator';
import { expect, test, type Page } from '@playwright/test';

import { hydrated } from './support/hydrated';
import { AS_CALLER, main, openCallList, tiles } from './support/operator-call/pages';
import { FIRST_SCRIPT } from './support/operator-call/script';

test.use(AS_CALLER);

// 대본은 가짜 서버가 기억한다. 다음 시험과 다음 파일이 처음 상태에서 시작하게 되돌린다.
test.afterEach(async ({ request }, testInfo) => {
  await request.post(`${testInfo.config.metadata.fixtureOrigin}/__reset`);
});

const button = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true });
const editor = (page: Page) => main(page).getByRole('form', { name: '통화 대본 고치기' });
const item = (page: Page, name: string) =>
  editor(page)
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name, exact: true }) });
const spoken = (page: Page, at: number) =>
  item(page, `${at}번 할 말`).getByRole('textbox', { name: '할 말', exact: true });
const changed = (page: Page) =>
  page.getByRole('alertdialog', { name: '고치는 사이에 대본이 바뀌었어요' });

async function openEditor(page: Page) {
  await page.goto('/admin/firms/script');
  await hydrated(button(page, '고치기'));
  await button(page, '고치기').click();
  await expect(editor(page).getByRole('heading', { name: '통화 순서' })).toBeFocused();
}

/** 고치는 사이에 다른 담당자가 먼저 저장한 것과 같다. */
const saveByOther = (page: Page, text: string) =>
  page.request.put(operatorCallScriptV1Operations.setOperatorCallScript.openApiPath, {
    data: {
      basedOnChangeId: '1',
      script: { ...FIRST_SCRIPT, steps: [{ title: '다른 글', text }] }
    }
  });

test('전화할 곳에서 대본을 열어 고치면 종이와 통화 화면에 고친 글이 선다', async ({ page }) => {
  await openCallList(page);
  await main(page).getByRole('link', { name: '통화 대본' }).click();
  await hydrated(button(page, '고치기'));
  await button(page, '고치기').click();

  await spoken(page, 1).fill('고친 첫 글이에요. ');
  await item(page, '1번 할 말').getByRole('button', { name: '1번 할 말에 업체 정보 넣기' }).click();
  await page.getByRole('menuitem', { name: '업체 이름' }).click();
  await expect(spoken(page, 1)).toHaveValue('고친 첫 글이에요. {업체 이름}');
  await expect(spoken(page, 1)).toBeFocused();
  await button(page, '저장').click();

  // 고치는 칸이 사라지면 고치기를 시작한 단추로 초점이 돌아온다.
  await expect(button(page, '고치기')).toBeFocused();
  await expect(main(page).getByRole('status')).toHaveText('통화 대본을 저장했어요');
  await expect(main(page).getByText('고친 첫 글이에요.')).toBeVisible();

  await openCallList(page);
  const name = (await tiles(page).getByRole('heading').first().textContent())!;
  await tiles(page).getByRole('button', { name: '전화하기' }).click();
  await expect(main(page).getByText(`고친 첫 글이에요. ${name}`)).toBeVisible();
});

test('빈 칸이 있으면 저장하지 않고 첫 빈 칸으로 가고, 차례를 옮겨도 누르던 항목에 초점이 남는다', async ({
  page
}) => {
  await openEditor(page);
  await item(page, '3번 할 말').getByRole('button', { name: '3번 할 말 위로' }).press('Enter');
  await expect(
    item(page, '2번 할 말').getByRole('button', { name: '2번 할 말 위로' })
  ).toBeFocused();
  await expect(spoken(page, 2)).toHaveValue(FIRST_SCRIPT.steps[2]!.text);

  await spoken(page, 2).fill('');
  await button(page, '저장').click();
  await expect(item(page, '2번 할 말').getByText('할 말을 적어 주세요')).toBeVisible();
  await expect(spoken(page, 2)).toBeFocused();
});

test('고치다 그만두면 묻고, 그만두면 고치기 전의 대본이 남는다', async ({ page }) => {
  await openEditor(page);
  await spoken(page, 1).fill('버릴 글이에요');
  await button(page, '그만두기').click();
  const asking = page.getByRole('alertdialog', { name: '고친 대본을 저장하지 않았어요' });
  await asking.getByRole('button', { name: '계속 고치기' }).click();
  await expect(asking).toBeHidden();
  await expect(spoken(page, 1)).toHaveValue('버릴 글이에요');

  await button(page, '그만두기').click();
  // 창을 연 두 번 누르기의 둘째 누름은 버리므로 창이 닫힐 때까지 누른다.
  await expect(async () => {
    await asking.getByRole('button', { name: '저장하지 않고 그만두기' }).click({ timeout: 1000 });
    await expect(asking).toBeHidden({ timeout: 500 });
  }).toPass();
  await expect(button(page, '고치기')).toBeFocused();
  await expect(main(page).getByText('버릴 글이에요')).toHaveCount(0);
});

test('고치는 사이 다른 대본이 저장되면 묻고, 불러오면 바뀐 대본에서 이어 고친다', async ({
  page
}) => {
  await openEditor(page);
  await spoken(page, 1).fill('내가 고친 글이에요');
  await saveByOther(page, '다른 담당자의 글이에요');
  await button(page, '저장').click();
  await expect(changed(page)).toBeVisible();

  // 바로 고르지 않고 닫으면 고치던 글이 그대로다.
  await page.keyboard.press('Escape');
  await expect(changed(page)).toBeHidden();
  await expect(spoken(page, 1)).toHaveValue('내가 고친 글이에요');

  await button(page, '저장').click();
  await changed(page).getByRole('button', { name: '바뀐 대본 불러오기' }).click();
  await expect(changed(page)).toBeHidden();
  await expect(spoken(page, 1)).toHaveValue('다른 담당자의 글이에요');
  await expect(item(page, '2번 할 말')).toHaveCount(0);
});

test('고치는 사이 다른 대본이 저장돼도 내 대본을 골라 저장할 수 있다', async ({ page }) => {
  await openEditor(page);
  await spoken(page, 1).fill('내가 고친 글이에요');
  await saveByOther(page, '다른 담당자의 글이에요');
  await button(page, '저장').click();
  await changed(page).getByRole('button', { name: '내가 고친 대본으로 저장' }).click();
  await expect(button(page, '고치기')).toBeFocused();
  await expect(main(page).getByText('내가 고친 글이에요')).toBeVisible();
  await page.reload();
  await expect(main(page).getByText('내가 고친 글이에요')).toBeVisible();
});

test('저장한 대본이 없으면 대본 쓰기에서 첫 대본을 저장한다', async ({
  page,
  request
}, testInfo) => {
  await request.post(`${testInfo.config.metadata.fixtureOrigin}/__reset?call-script=none`);
  await page.goto('/admin/firms/script');
  await expect(main(page).getByText('저장한 통화 대본이 없어요')).toBeVisible();
  await expect(main(page).getByRole('button', { name: '인쇄' })).toHaveCount(0);
  await hydrated(button(page, '대본 쓰기'));
  await button(page, '대본 쓰기').click();
  await item(page, '1번 할 말').getByRole('textbox', { name: '제목' }).fill('처음');
  await spoken(page, 1).fill('처음 쓴 글이에요');
  await button(page, '저장').click();
  await expect(main(page).getByText('처음 쓴 글이에요')).toBeVisible();
});

const long = (length: number) =>
  '{업체 이름}에 맞춰 지어낸 긴 시험 글이에요. '.repeat(20).slice(0, length);

/** 인쇄할 쪽마다의 크기(pt)다. */
async function printedPages(page: Page) {
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
  return [...pdf.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/gu)].map(
    ([, width, height]) => [Math.round(Number(width)), Math.round(Number(height))]
  );
}

test('글이 길어도 글자를 줄여 앞뒤 두 쪽에 인쇄한다', async ({ page }) => {
  const saved = await page.request.put(
    operatorCallScriptV1Operations.setOperatorCallScript.openApiPath,
    {
      data: {
        basedOnChangeId: '1',
        script: {
          steps: Array.from({ length: 3 }, () => ({ title: '긴 글', text: `${long(250)}끝` })),
          replies: Array.from({ length: 12 }, () => ({
            heard: '길게 지어낸 시험 말이에요?',
            text: `${long(120)}끝`,
            result: null
          }))
        }
      }
    }
  );
  expect(saved.ok()).toBe(true);
  await page.goto('/admin/firms/script');
  await hydrated(button(page, '인쇄'));
  expect(await printedPages(page)).toHaveLength(2);
});

test('인쇄하면 통화 순서와 상대 말이 A4 한 쪽씩이고 화면의 머리와 단추는 나오지 않는다', async ({
  page
}) => {
  await page.goto('/admin/firms/script');
  await hydrated(button(page, '인쇄'));
  const sizes = await printedPages(page);
  // A4는 595×842pt다. 브라우저가 반올림해 1pt까지 다를 수 있다.
  expect(sizes).toHaveLength(2);
  for (const [width, height] of sizes) {
    expect(Math.abs(width! - 595)).toBeLessThanOrEqual(1);
    expect(Math.abs(height! - 842)).toBeLessThanOrEqual(1);
  }

  await page.emulateMedia({ media: 'print' });
  await expect(main(page).getByRole('heading', { name: '통화 순서' })).toBeVisible();
  await expect(main(page).getByRole('heading', { name: '통화 대본' })).toBeHidden();
  await expect(button(page, '인쇄')).toBeHidden();
  await expect(page.getByRole('navigation', { name: '운영 메뉴' })).toBeHidden();
});

for (const width of [375, 768, 1366, 2560]) {
  test(`${width}px에서 대본을 보고 고치는 동안 옆으로 넘치지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const over = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
    await page.goto('/admin/firms/script');
    await hydrated(button(page, '고치기'));
    expect(await over()).toBeLessThanOrEqual(0);
    await button(page, '고치기').click();
    await expect(editor(page)).toBeVisible();
    expect(await over()).toBeLessThanOrEqual(0);
  });
}
