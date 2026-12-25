/**
 * @module 책임: 전국 개찰(`/openings`, #1453)에 그릴 것이 없을 때와 기다리거나 읽지 못했을 때의 문장과 단추, 그동안 그림 자리가 움직이지 않는지를 실제 브라우저에서
 * 확인한다.
 */
import { expect, test, type Page } from '@playwright/test';

import { rewriteMarks, stopRewriting } from './support/home/home-intake';
import { watchShifts } from './support/home/home-motion';
import { signInHome } from './support/home/home-page';
import { sidoId } from '../src/app/(workspace)/home/__fixtures__/national-regions';
import { openingDayAt } from './support/openings/notices';
import {
  addressOf,
  canvas,
  choice,
  failDays,
  headingOf,
  holdDays,
  openOpenings,
  openingsReady,
  resultsComing,
  stage
} from './support/openings/openings-page';

test.use({ viewport: { width: 1366, height: 633 } });

test.afterEach(stopRewriting);

const collected = (page: Page, at: string) =>
  page.locator('#main-content p').filter({ hasText: `마지막 수집${at}` });
const heading = (page: Page) => page.getByRole('heading', { level: 1 }).filter({ visible: true });
/** 모든 화면이 함께 쓰는 위 머리의 오른쪽 묶음이다. 계정을 읽고 나면 글이 짧아져 옮겨 가므로, 이 화면의 밀림으로 세지 않는다. */
const SHELL_ACCOUNT = '[data-slot="workspace-header-inner"] > div';

test('처음 읽는 동안 그림 자리에 불러오는 중이라고 쓰고, 다 읽은 뒤에도 자리가 그대로다', async ({
  page
}) => {
  const release = await holdDays(page);
  await signInHome(page, '10');
  await page.goto(addressOf('usual'));
  await expect(stage(page).getByText('불러오는 중이에요')).toBeVisible();
  await expect(heading(page)).toHaveText(headingOf('usual'));
  const waiting = await stage(page).boundingBox();
  const shifted = await watchShifts(page, SHELL_ACCOUNT);
  await release();
  await expect(stage(page).getByText('불러오는 중이에요')).toHaveCount(0);
  expect(await stage(page).boundingBox()).toEqual(waiting);
  expect(await shifted()).toBe(0);
});

test('다른 날을 받는 동안에는 앞 그림을 두고, 제목은 바로 바뀐다', async ({ page }) => {
  await openOpenings(page, 'few');
  const release = await holdDays(page);
  await page.getByRole('button', { name: '다음 개찰일' }).click();
  await expect(heading(page)).toHaveText(headingOf('crowded'));
  await expect(stage(page)).toHaveAttribute('aria-busy', 'true');
  await expect(canvas(page)).toBeVisible();
  await expect(stage(page).getByText('불러오는 중이에요')).toHaveCount(0);
  await release();
});

test('하루를 읽지 못하면 까닭을 말하고, 다시 시도하면 그림이 선다', async ({ page }) => {
  const recover = await failDays(page);
  await signInHome(page, '10');
  await page.goto(addressOf('usual'));
  const failed = stage(page).getByRole('alert');
  await expect(failed).toContainText('개찰 결과를 불러오지 못했어요');
  await recover();
  await stage(page).getByRole('button', { name: '다시 시도' }).click();
  await openingsReady(page);
  await expect(failed).toHaveCount(0);
  await expect(canvas(page)).toBeVisible();
});

test('새 결과를 받지 못하면 알리고, 그림과 단추를 그대로 둔다', async ({ page }) => {
  const arrive = await resultsComing(page, 3);
  await openOpenings(page, 'today');
  await arrive();
  const fresh = page.getByRole('button', { name: '새 결과 3건' });
  await expect(fresh).toBeVisible();
  await failDays(page);
  await fresh.click();
  await expect(page.getByLabel('알림').getByText('새 결과를 불러오지 못했어요')).toBeVisible();
  await expect(canvas(page)).toBeVisible();
  await expect(fresh).toBeVisible();
});

test('결과가 하나도 없는 날은 표를, 그날 공고가 없는 지역은 전국을 보게 한다', async ({ page }) => {
  await openOpenings(page, 'nothingDrawn');
  await stage(page).getByRole('button', { name: '표로 보기' }).click();
  await expect(stage(page).getByRole('table')).toBeVisible();

  // 하나뿐인 날의 공고는 경남에 있다.
  await openOpenings(page, 'single', { area: 'all' });
  await page.getByRole('button', { name: /다른 지역/ }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^제주/ })).toBeDisabled();
});

test('수집이 밀린 날에는 결과가 안 나왔다고 하지 않고 마지막으로 수집한 날을 함께 쓴다', async ({
  page
}) => {
  const today = openingDayAt('today');
  const lastNight = new Date(Date.parse(`${today}T09:30:00Z`) - 86_400_000)
    .toISOString()
    .replace('.000Z', 'Z');
  let through = `${today}T01:30:00Z`;
  await rewriteMarks(page, (marks) => ({
    ...marks,
    visible: { ...marks.visible, resultsThrough: through },
    asOf: `${today}T01:42:00Z`
  }));
  // 경기는 오늘 개찰 전인 공고뿐이다.
  const gyeonggi = sidoId('8');
  await openOpenings(page, 'today', { area: gyeonggi });
  await expect(stage(page).getByText('아직 나온 결과가 없어요')).toBeVisible();
  await expect(collected(page, '10:30')).toBeVisible();

  // 명단이 나와야 넣은 공고인지 안다.
  await openOpenings(page, 'today', { area: gyeonggi, who: 'mine' });
  await expect(
    stage(page).getByText('업체 명단이 아직 다 들어오지 않아 넣은 공고를 확인하지 못했어요')
  ).toBeVisible();
  await expect(stage(page).getByRole('button', { name: '모든 공고 보기' })).toBeVisible();

  through = lastNight;
  await openOpenings(page, 'today', { area: gyeonggi });
  await expect(stage(page).getByText('들어온 결과가 아직 없어요')).toBeVisible();
  await expect(stage(page).getByRole('button', { name: '이전 개찰일 보기' })).toBeVisible();
  await expect(collected(page, '어제 18:30')).toBeVisible();
});

test('넣은 적이 없는 계정은 내 공고를 고를 수 없고, 사업장이 없는 계정은 등록하러 간다', async ({
  page
}) => {
  await openOpenings(page, 'usual', { account: '3-zero' });
  await expect(choice(page, '볼 공고', /^내 공고/)).toBeDisabled();
  await openOpenings(page, 'usual', { account: '0' });
  const register = page.locator('#main-content').getByRole('link', { name: '사업장 등록' });
  await expect(register).toHaveAttribute('href', '/account');
});
