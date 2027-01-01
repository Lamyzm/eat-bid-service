/**
 * @module 책임: 새 홈(`/home`)의 움직임(#1289)이 기기의 움직임 줄이기 설정을 켜도 하나도 빠지지 않고 도는지, 숫자가 구르는 동안에도 글자는 최종 값이고
 * 둘레가 밀리지 않는지를 실제 브라우저에서 확인한다.
 */
import { expect, test, type Page } from '@playwright/test';

import { lookAgain, stopRewriting, watchBuild } from './support/home/home-intake';
import {
  FIRST_ROLL,
  looksDuring,
  movementFromStart,
  movementOf,
  MOVING,
  type Seen
} from './support/home/home-motion';
import {
  frame,
  homeReady,
  openHome,
  pickBusiness,
  settled,
  sheet,
  signInHome,
  pressTile
} from './support/home/home-page';

const ACCOUNT = '10-usual';
const DIGITS = 'number-flow-react';
const SLOW_CODE = 1_200;
const DIAL_FILL = '[data-tile="clock"] [data-slot="dial-fill"]';
const RISE_LINES = '[data-tile="missed"] [data-slot="rise-lines"]';

test.use({ viewport: { width: 1366, height: 633 } });

test.afterEach(stopRewriting);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

/** 화면을 열고, 기기가 정말 움직임 줄이기를 켠 상태인지 먼저 본다. */
async function open(page: Page, search = ''): Promise<void> {
  await openHome(page, { account: ACCOUNT, search });
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(
    true
  );
}

function expectAllMoved(seen: Seen<Record<string, never>>): void {
  const stopped = Object.entries(seen).filter(([, looks]) => looks < MOVING);
  expect(stopped, '움직이지 않고 바로 바뀐 것').toEqual([]);
}

test.describe('움직임 줄이기를 켠 기기에서도 움직인다', () => {
  test('처음 들어오면 칸의 큰 숫자가 굴러 서고 고리와 바늘과 곡선과 막대가 자란다', async ({
    page
  }) => {
    const seen = await movementFromStart(
      page,
      {
        '큰 숫자': FIRST_ROLL,
        고리: { selector: DIAL_FILL, read: 'stroke-dashoffset' },
        바늘: { selector: '[data-tile="clock"] [data-slot="dial-hand"]', read: 'rotate' },
        '누적 곡선': { selector: RISE_LINES, read: 'clip-path' },
        '순위 막대': { selector: '[data-tile="rank"] [data-slot="row-fill"]', read: 'translate' }
      },
      () => open(page)
    );
    expectAllMoved(seen);
  });

  test('시계를 펼친 주소로 들어오면 고리가 차고 바늘이 돌아 선다', async ({ page }) => {
    const seen = await movementFromStart(
      page,
      {
        고리: { selector: '[data-slot="dial-fill"]', read: 'stroke-dashoffset' },
        바늘: { selector: '[data-slot="dial-hand"]', read: 'rotate' }
      },
      () => open(page, '?open=clock')
    );
    expectAllMoved(seen);
  });

  test('화면 코드를 하나도 받지 못해도 서버가 그린 큰 숫자는 보이는 순간부터 굴러 선다', async ({
    page
  }) => {
    await page.route(/\/_next\/static\/.*\.js/, (route) => route.abort());
    await signInHome(page, ACCOUNT);
    const seen = await movementFromStart(page, { '큰 숫자': FIRST_ROLL }, () => page.goto('/home'));
    expectAllMoved(seen);
  });

  test('사업장을 바꾸면 칸마다 큰 숫자가 앞 값에서 굴러 바뀐다', async ({ page }) => {
    await open(page);
    const seen = await movementOf(
      page,
      { '큰 숫자': { selector: `[data-slot="tile-number"] ${DIGITS}`, read: 'digits' } },
      () => pickBusiness(page, /온누리미트/)
    );
    expectAllMoved(seen);
  });

  test('보는 동안 새 결과가 들어오면 이번 달 낙찰 수가 굴러 바뀐다', async ({ page }) => {
    const build = await watchBuild(page);
    await open(page);
    const number = frame(page, 'results').locator('[data-slot="tile-number"]');
    const before = await number.textContent();
    build.buildId = '41';
    const seen = await movementOf(
      page,
      {
        '큰 숫자': {
          selector: `[data-tile="results"] [data-slot="tile-number"] ${DIGITS}`,
          read: 'digits'
        }
      },
      async () => {
        await lookAgain(page);
        await expect(number).not.toHaveText(before ?? '');
      }
    );
    expectAllMoved(seen);
  });

  test('칸을 펼치고 닫으면 여섯 칸이 새 자리로 이어 움직이고 내용이 드러난다', async ({ page }) => {
    await open(page);
    const probes = {
      칸: { selector: '[data-slot="board-tile"]', read: 'box' },
      내용: { selector: '[data-expanded] [data-slot="tile-full"]', read: 'opacity' }
    } as const;
    // 처음 펼칠 때는 내용을 받아 오는 일이 섞이므로 한 번 여닫은 뒤에 잰다.
    await pressTile(page, 'results');
    await homeReady(page);
    await page.keyboard.press('Escape');
    await settled(page);
    expectAllMoved(await movementOf(page, probes, () => pressTile(page, 'results')));
    await homeReady(page);
    expectAllMoved(await movementOf(page, { 칸: probes.칸 }, () => page.keyboard.press('Escape')));
  });

  test('시각을 고르면 바늘이 돌고 가운데 숫자가 굴러 바뀐다', async ({ page }) => {
    await open(page, '?open=clock');
    const seen = await movementOf(
      page,
      {
        바늘: { selector: '[data-expanded] [data-slot="dial-hand"]', read: 'rotate' },
        '가운데 숫자': { selector: `[data-expanded] ${DIGITS}`, read: 'digits' }
      },
      () => page.getByRole('button', { name: /^9시 \d+건/ }).click()
    );
    expectAllMoved(seen);
  });

  test('달을 옮기면 합계가 굴러 바뀌고, 날을 고르면 고른 테두리가 미끄러진다', async ({ page }) => {
    await open(page, '?open=results');
    const seen = await movementOf(
      page,
      { 합계: { selector: `[data-expanded] ${DIGITS}`, read: 'digits' } },
      () => page.getByRole('button', { name: '이전 달' }).click()
    );
    expectAllMoved(seen);
    await homeReady(page);
    const picked = await movementOf(
      page,
      { '고른 날': { selector: '[data-expanded] [data-slot="picked-mark"]', read: 'box' } },
      () =>
        page
          .getByRole('button', { name: /^11월 \d+일 .요일 개찰 \d+건/ })
          .first()
          .click()
    );
    expectAllMoved(picked);
  });

  test('eatbid 값이었다면 낙찰 칸을 펼친 채 사업장을 바꾸면 합계와 달 막대가, 공고를 고르면 값 자가 이어 움직인다', async ({
    page
  }) => {
    await open(page, '?open=missed');
    const seen = await movementOf(
      page,
      {
        '달 막대': { selector: '[data-expanded] [data-slot="column-fill"]', read: 'translate' },
        '두 낙찰 수': {
          selector: `[data-expanded] [data-slot="tile-facts"] ${DIGITS}`,
          read: 'digits'
        },
        '작은 숫자': {
          selector: '[data-expanded] [data-slot="flow-step"]::before',
          read: 'transform'
        }
      },
      () => pickBusiness(page, /온누리미트/)
    );
    expectAllMoved(seen);
    await homeReady(page);
    const gauge = await movementOf(
      page,
      { '값 자': { selector: '[data-expanded] [data-tip]', read: 'box' } },
      () => sheet(page).getByRole('row').nth(2).getByRole('button').click()
    );
    expectAllMoved(gauge);
  });

  test('누적 달을 바꾸면 순위 줄이 자리를 옮기고 막대와 건수가 이어 바뀐다', async ({ page }) => {
    await open(page, '?open=rank');
    const seen = await movementOf(
      page,
      {
        '고른 달': { selector: '[data-expanded] [data-slot="picked-mark"]', read: 'box' },
        줄: { selector: '[data-expanded] [data-slot="tile-sheet"] li', read: 'box' },
        막대: { selector: '[data-expanded] [data-slot="row-fill"]', read: 'translate' },
        건수: { selector: '[data-expanded] [data-slot="flow-step"]::before', read: 'transform' }
      },
      () => page.getByRole('button', { name: '2026년 3월' }).click()
    );
    expectAllMoved(seen);
  });
});

test('화면 코드가 늦게 붙어도 이미 다 자란 고리와 곡선과 막대는 다른 칸을 여닫을 때 다시 자라지 않는다', async ({
  page
}) => {
  // 자라는 움직임이 끝난 뒤에야 화면 코드를 받는다.
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await page.waitForTimeout(SLOW_CODE);
    await route.continue();
  });
  await open(page);
  const seen = await looksDuring(
    page,
    {
      고리: { selector: DIAL_FILL, read: 'stroke-dashoffset' },
      '누적 곡선': { selector: RISE_LINES, read: 'clip-path' },
      '순위 막대': { selector: '[data-tile="rank"] [data-slot="row-fill"]', read: 'translate' }
    },
    async () => {
      await pressTile(page, 'results');
      await homeReady(page);
      await expect(frame(page, 'rank').locator('[data-slot="tile-figure"]')).toBeHidden();
      await page.keyboard.press('Escape');
      await settled(page);
    }
  );
  expect(seen).toEqual({ 고리: 1, '누적 곡선': 1, '순위 막대': 1 });
});

test('숫자가 구르는 동안에도 글자는 앞 값과 새 값뿐이고 칸과 둘레는 밀리지 않는다', async ({
  page
}) => {
  await open(page);
  const number = frame(page, 'results').locator('[data-slot="tile-number"]');
  const before = await number.textContent();
  const seen = await looksDuring(
    page,
    {
      글자: { selector: '[data-slot="tile-number"]', read: 'text' },
      칸: { selector: '[data-slot="board-tile"]', read: 'box' },
      '칸 제목': { selector: '[data-slot="tile-title"]', read: 'box' },
      '숫자 자리': { selector: '[data-slot="tile-number"]', read: 'box' },
      // 이번 달 칸의 글은 큰 수 옆에 서서 수의 폭을 따라 옮겨진다.
      '숫자 아래 글': {
        selector: '[data-slot="tile-caption"]:not([data-slot="results-head"] *)',
        read: 'box'
      }
    },
    async () => {
      await pickBusiness(page, /온누리미트/);
      await expect(number).not.toHaveText(before ?? '');
    }
  );
  expect(seen.글자).toBe(2);
  expect(seen.칸).toBe(1);
  expect(seen['칸 제목']).toBe(1);
  expect(seen['숫자 자리']).toBeLessThanOrEqual(2);
  expect(seen['숫자 아래 글']).toBeLessThanOrEqual(2);
});
