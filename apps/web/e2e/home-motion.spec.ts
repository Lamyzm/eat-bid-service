/**
 * @module 책임: 새 홈(`/home`)의 움직임(#1289)이 기기의 움직임 줄이기 설정을 켜도 하나도 빠지지 않고 도는지, 숫자가 구르는 동안에도 글자는 최종 값이고
 * 둘레가 밀리지 않는지를 실제 브라우저에서 확인한다.
 */
import { expect, test, type Page } from '@playwright/test';

import { lookAgain, watchBuild } from './support/home/home-intake';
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
  toggle
} from './support/home/home-page';

const ACCOUNT = '10-usual';
const DIGITS = 'number-flow-react';

test.use({ viewport: { width: 1366, height: 633 } });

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
  test('처음 들어오면 칸의 큰 숫자가 굴러 서고 시계 고리와 막대가 자란다', async ({ page }) => {
    const seen = await movementFromStart(
      page,
      {
        '큰 숫자': FIRST_ROLL,
        '시계 고리': { selector: '[data-slot="dial-fill"]', read: 'stroke-dashoffset' },
        '시계 바늘': { selector: '[data-slot="dial-hand"]', read: 'rotate' },
        막대: { selector: '[data-slot="row-fill"]', read: 'translate' }
      },
      () => open(page)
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
    await toggle(page, 'results').click();
    await homeReady(page);
    await page.keyboard.press('Escape');
    await settled(page);
    expectAllMoved(await movementOf(page, probes, () => toggle(page, 'results').click()));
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

  test('전국 지도에서 다른 지역을 고르면 색이 서서히 옮겨 가고 결과 건수가 밀려 바뀐다', async ({
    page
  }) => {
    await open(page, '?open=openings');
    const map = frame(page, 'openings').getByRole('group', { name: '지역 고르기' });
    const pick = async (name: RegExp) => {
      await map.getByRole('button', { name }).focus();
      await page.keyboard.press('Enter');
    };
    await pick(/^서울 /);
    await homeReady(page);
    const seen = await movementOf(
      page,
      {
        지도: { selector: '[data-expanded] g[role="button"] > *', read: 'fill' },
        건수: { selector: '[data-expanded] [data-slot="flow-step"]::before', read: 'transform' }
      },
      () => pick(/^경기 /)
    );
    expectAllMoved(seen);
  });

  test('놓쳤지만 칸을 펼친 채 사업장을 바꾸면 합계와 달 막대가, 공고를 고르면 값 자가 이어 움직인다', async ({
    page
  }) => {
    await open(page, '?open=missed');
    const seen = await movementOf(
      page,
      {
        '달 막대': { selector: '[data-expanded] [data-slot="column-fill"]', read: 'translate' },
        '합계 금액': { selector: `[data-expanded] ${DIGITS}`, read: 'digits' },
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

  test('품목을 고르면 고른 표시가 미끄러지고 건수가 바뀐다', async ({ page }) => {
    await open(page, '?open=notices');
    const picker = frame(page, 'notices').getByRole('group', { name: '품목 고르기' });
    await picker.getByRole('button', { name: /^육류/ }).click();
    await homeReady(page);
    const seen = await movementOf(
      page,
      {
        '고른 품목': { selector: '[data-expanded] [data-slot="picked-mark"]', read: 'box' },
        건수: { selector: `[data-expanded] ${DIGITS}`, read: 'digits' }
      },
      () => picker.getByRole('button', { name: /^수산물/ }).click()
    );
    expectAllMoved(seen);
  });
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
      '숫자 아래 글': { selector: '[data-slot="tile-caption"]', read: 'box' }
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
