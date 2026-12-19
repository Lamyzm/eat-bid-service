/**
 * @module 책임: 공고 상세(D2 #932)가 개찰 전·개찰 뒤·명단 대기 세 상태를 폭 넷(400·1366·1920·3840)에서 콘솔 오류·초록 없이 답 숫자
 * 하나로 세우는지, 지난 낙찰 점 그림이 방향키로 읽히는지, 값 칸이 붙어 따라오는지, 낙찰 업체 칸이 한 번만 그려져 넓은 폭에서 셋째 칸으로
 * 옮겨지는지, 긴 실명 10곳의 이름표가 겹치지 않는지, 명단이 들어와도 판 높이가 그대로인지 검사한다. 공고·명단·장부는 fixture 서버의
 * 합성 표본이다.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  AUCTION_FIXTURE_RESET_PATH,
  CROWDED_AUCTION_ID,
  FAILED_AUCTION_ID,
  ROSTER_ARRIVE_PATH,
  SETTLED_AUCTION_ID,
  UPCOMING_AUCTION_ID,
  WAITING_AUCTION_ID
} from './support/auction-detail-fixture';
import {
  collectConsoleErrors,
  expectNoComputedGreen,
  expectOneAnswerNumber
} from './support/screen-checks';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

const FIXTURE_ORIGIN = `http://127.0.0.1:${process.env.EATBID_FIXTURE_PORT ?? 4410}`;
const WIDTHS = [400, 1366, 1920, 3840] as const;

async function documentOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function open(page: Page, auctionId: string, width: number) {
  // 셸의 provider 세션 hook이 `/api/auth/get-session`을 읽는다. fixture 서버는 provider 경로를 재현하지 않아 404가 콘솔 오류로 남으므로
  // 로그인하지 않은 답(null)을 준다(work-screen.spec.ts와 같은 까닭).
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
  await page.setViewportSize({ width, height: width >= 3840 ? 2160 : width <= 400 ? 860 : 900 });
  await page.goto(`/auctions/${auctionId}`);
  await expect(page.getByRole('heading', { name: '칠산초등학교', level: 1 })).toBeVisible();
}

test.describe('사업장 둘 계정', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

  for (const width of WIDTHS) {
    test(`${width}폭 개찰 전 화면은 콘솔 오류·초록 없이 답 숫자 하나로 서고 문서를 옆으로 밀지 않는다`, async ({
      page
    }) => {
      const console = collectConsoleErrors(page);
      await open(page, UPCOMING_AUCTION_ID, width);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('[data-slot="value-rail"]')).toContainText('89.217%');
      await expectNoComputedGreen(page);
      await expectOneAnswerNumber(page);
      expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
      console.expectNone();
    });
  }

  test('개찰 전 화면은 학교 위치를 주소 줄과 새 창 지도 링크로 내고 같은 날 이 학교 공고를 잇는다', async ({
    page
  }) => {
    await open(page, UPCOMING_AUCTION_ID, 1366);
    const location = page.locator('[data-slot="school-location"]');
    await expect(location).toContainText('양산시');
    const map = location.getByRole('link', { name: '지도에서 보기, 새 창으로 열림' });
    await expect(map).toHaveAttribute('target', '_blank');
    await expect(map).toHaveAttribute('rel', /noopener/);
    await expect(page.locator('[data-slot="same-day"]')).toContainText('가공식품');
  });

  test('지난 낙찰 점 그림은 방향키로 점을 옮겨 공고마다 낙찰 값을 읽어 준다', async ({ page }) => {
    await open(page, UPCOMING_AUCTION_ID, 1366);
    const plot = page.getByRole('group', {
      name: '방향키로 점을 옮기면 공고마다 낙찰 값을 읽어 줘요'
    });
    await plot.focus();
    await page.keyboard.press('Home');
    const live = plot.locator('[aria-live="polite"]');
    await expect(live).toContainText('낙찰 값');
    const first = await live.textContent();
    await page.keyboard.press('ArrowRight');
    await expect(live).not.toHaveText(first ?? '');
    await page.keyboard.press('Escape');
    await expect(live).toHaveText('');
  });

  test('1366폭에서 아래로 내려도 eatbid 값 칸은 화면 안에 붙어 따라온다', async ({ page }) => {
    await open(page, UPCOMING_AUCTION_ID, 1366);
    const rail = page.locator('[data-slot="value-rail"]');
    await expect(rail).toBeVisible();
    await page.mouse.wheel(0, 900);
    await expect.poll(async () => (await rail.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(0);
    await expect(rail).toBeInViewport();
  });

  test('낙찰 업체 칸은 한 번만 그려져 좁은 폭은 탭 뒤, 넓은 폭은 셋째 칸으로 옮겨지고 넓어지면 보기가 지난 낙찰로 돌아온다', async ({
    page
  }) => {
    await open(page, UPCOMING_AUCTION_ID, 1366);
    const winners = page.locator('[data-slot="pre-winners"]');
    await expect(winners).toHaveCount(1);
    await expect(page.locator('[data-slot="winners-list"]')).toHaveCount(1);
    await winners.evaluate((element) => element.setAttribute('data-probe', 'same-node'));
    const tab = page.getByRole('tab', { name: '낙찰 업체' });
    await tab.click();
    await expect(page).toHaveURL(/view=winners/);
    await expect(winners).toBeVisible();

    await page.setViewportSize({ width: 3840, height: 2160 });
    await expect(tab).toBeHidden();
    await expect(winners).toBeVisible();
    await expect(page).not.toHaveURL(/view=winners/);
    await expect(page.locator('[data-slot="pre-board"]')).toHaveAttribute('data-view', 'past');
    // 같은 마디가 자리만 옮겼다 — 다시 그렸으면 표지가 사라진다.
    await expect(page.locator('[data-probe="same-node"]')).toHaveCount(1);
    await expect(page.locator('[data-slot="winners-list"]')).toHaveCount(1);
    const box = await winners.boundingBox();

    await page.setViewportSize({ width: 1366, height: 900 });
    await expect(tab).toBeVisible();
    await page.setViewportSize({ width: 3840, height: 2160 });
    await expect.poll(async () => await winners.boundingBox()).toEqual(box);
  });

  test('1366폭 지난 낙찰 표는 줄에 개찰·낙찰 업체·하한선과 차이만 두고 줄을 누르면 근거가 열리며, 1920폭에서는 근거 칸을 줄에 펴고, 처음 그릴 때 흔들리지 않는다', async ({
    page
  }) => {
    // 처음 그려질 때 이 판이 흔들리지 않는지 보려고 문서가 열리기 전에 관찰을 건다. 이동 출처가 이 판 안에 있는 것만 센다 — 위 머리의
    // 가로 흔들림은 이 판과 무관하다. 누른 뒤 0.5초 안의 이동(hadRecentInput)은 사용자가 부른 것이라 세지 않는다.
    await page.addInitScript(() => {
      const shifts: number[] = [];
      Object.assign(window, { panelShifts: shifts });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
          sources: readonly { node: Node | null }[];
        })[]) {
          const panel = document.querySelector('section[aria-labelledby="past-table-title"]');
          const inPanel = entry.sources.some(
            (source) => panel !== null && source.node !== null && panel.contains(source.node)
          );
          if (!entry.hadRecentInput && inPanel) shifts.push(entry.value);
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await open(page, UPCOMING_AUCTION_ID, 1366);
    await page.waitForLoadState('networkidle');
    const table = page.locator('section[aria-labelledby="past-table-title"] table');
    await table.scrollIntoViewIfNeeded();
    const heads = table.locator('thead th:visible');
    await expect(heads).toHaveText([/.+/u, '개찰', '낙찰 업체', '하한선과 차이', '자세히 보기']);
    const first = table.locator('tbody tr').first();
    expect((await first.boundingBox())!.height).toBeGreaterThanOrEqual(52);

    const toggle = first.getByRole('button', { name: /낙찰 자세히 보기$/u });
    const detail = table.locator('[data-slot="past-awards-detail"]').first();
    await expect(detail).toBeHidden();
    // 줄 아무 데나 눌러도 열린다 — 끝 칸 단추가 줄 위를 덮는다.
    await first.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(detail).toBeVisible();
    for (const label of ['기초금액', '하한선', '낙찰 값', '참여']) {
      await expect(detail.getByText(label, { exact: true })).toBeVisible();
    }
    await toggle.press('Enter');
    await expect(detail).toBeHidden();

    // 넓은 판(표 1024 이상)은 근거 칸을 줄에 펴고 펼침 단추를 거둔다.
    await page.setViewportSize({ width: 1920, height: 900 });
    await expect(heads).toHaveText([
      /.+/u,
      '개찰',
      '낙찰 업체',
      '기초금액',
      '하한선',
      '낙찰 값',
      '참여',
      '하한선과 차이'
    ]);
    await expect(toggle).toBeHidden();

    const shifts = await page.evaluate(
      () => (window as unknown as { panelShifts: number[] }).panelShifts
    );
    expect(shifts.reduce((sum, value) => sum + value, 0)).toBe(0);
  });

  test('개찰 뒤 명단은 내 사업장 두 줄을 사업장 번호와 표지로 남긴다', async ({ page }) => {
    await open(page, SETTLED_AUCTION_ID, 1366);
    const roster = page.locator('[data-slot="roster-panel"]');
    await expect(roster.getByText('내 사업장')).toHaveCount(2);
    await expect(page.locator('[data-slot="value-place-panel"]')).toContainText('낙찰 값');
    await expect(page.locator('[data-slot="value-place-panel"]')).toContainText('89.350%');
  });
});

test.describe('긴 실명 사업장 10곳 계정', () => {
  // 명단 대기 공고는 fixture 서버의 상태 하나를 바꿔 명단을 들이므로 이 묶음은 차례로 돈다.
  test.describe.configure({ mode: 'serial' });
  test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}10`) });

  for (const width of WIDTHS) {
    test(`${width}폭 개찰 뒤 화면은 답 하나로 서고 내 점마다 이름표나 번호가 있으며 이름표는 두 줄 안에서 겹치지 않는다`, async ({
      page
    }) => {
      const console = collectConsoleErrors(page);
      await open(page, CROWDED_AUCTION_ID, width);
      await page.waitForLoadState('networkidle');
      const panel = page.locator('[data-slot="value-place-panel"]');
      await expect(panel).toContainText('낙찰 값');
      await expect(panel).toContainText('90.048%');
      const othersToggle = panel.getByRole('button', { name: /다른 업체/ });
      await expect(othersToggle).toHaveAttribute('aria-pressed', 'false');
      // 꺼진 범례는 흐린 글만 쓴다 — 취소선은 '없음'으로 읽혀 쓰지 않는다(사장님 2026-12-15).
      expect(await othersToggle.evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe(
        'none'
      );

      const plot = page.locator('[data-slot="value-place-plot"]');
      const labels = plot.locator('[data-slot="dot-label"]');
      // 그림 층은 틀이 폭을 잰 뒤(ResizeObserver 첫 보고)에야 그려진다. count()는 기다리지 않으므로 낙찰 값 이름표
      // (이 공고에 늘 하나)가 붙을 때까지 기다린 뒤 센다 — 먼저 세면 모두 0이 되어 이름표 수가 -1로 읽힌다(#1031).
      await expect(labels.first()).toBeAttached();
      const marks = await plot.locator('[data-slot="place-mark"]').count();
      const mine = await plot.locator('[data-slot="place-mark"][data-kind="mine"]').count();
      const numbers = await plot.locator('[data-slot="dot-number"]').count();
      // 낙찰 값 이름표는 내 점이 아니라 뺀다.
      const markLabels = (await labels.count()) - 1;
      if ((await plot.getAttribute('data-label-mode')) === 'numbered') {
        // 번호는 내 점에만 하나씩 — 그때 보인 eatbid 값 점은 모양(채운 점)으로 가른다.
        expect(numbers).toBe(mine);
        expect(markLabels).toBe(0);
      } else {
        expect(markLabels).toBe(marks);
      }
      const lanes = await labels.evaluateAll((nodes) =>
        nodes.map((node) => Number(node.getAttribute('data-lane')))
      );
      expect(Math.max(...lanes)).toBeLessThanOrEqual(1);
      const boxes = await labels.locator('text').evaluateAll((nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect();
          return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
        })
      );
      for (const [index, box] of boxes.entries()) {
        for (const other of boxes.slice(index + 1)) {
          const overlap =
            box.left < other.right - 0.5 &&
            other.left < box.right - 0.5 &&
            box.top < other.bottom - 0.5 &&
            other.top < box.bottom - 0.5;
          expect(overlap).toBe(false);
        }
      }

      // 명단의 답 칸(기초금액 대비)과 결과 칸은 긴 이름·내 사업장 표지가 있어도 판 안에 보인다.
      // 판 테두리가 아니라 안쪽 여백을 뺀 내용 폭과 견준다 — 표가 여백까지 밀려도 글이 잘린다.
      const rosterBox = await page.locator('[data-slot="roster-panel"]').evaluate((node) => {
        const box = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return { x: box.x, width: box.width - Number.parseFloat(style.paddingRight) };
      });
      const cells = page
        .locator('[data-slot="roster-panel"] tbody tr[data-mine]')
        .first()
        .locator('td');
      for (const index of [2, 4]) {
        const cell = await cells.nth(index).boundingBox();
        expect(
          rosterBox !== null &&
            cell !== null &&
            cell.x + cell.width <= rosterBox.x + rosterBox.width + 0.5
        ).toBe(true);
      }

      await expectNoComputedGreen(page);
      await expectOneAnswerNumber(page);
      expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
      console.expectNone();
    });
  }

  for (const width of [400, 1366]) {
    test(`${width}폭 개찰 전 값 칸은 긴 사업장 이름을 골라도 칸 폭을 넘지 않고 주 단추가 칸 안에 있다`, async ({
      page
    }) => {
      await open(page, UPCOMING_AUCTION_ID, width);
      const rail = page.locator('[data-slot="value-rail"]');
      await expect(rail).toBeVisible();
      expect(
        await rail.evaluate((node) => node.scrollWidth - node.clientWidth)
      ).toBeLessThanOrEqual(1);
      const railBox = await rail.boundingBox();
      const cta = await rail.getByRole('link', { name: /eaT에서 열기/ }).boundingBox();
      expect(
        railBox !== null && cta !== null && cta.x + cta.width <= railBox.x + railBox.width + 0.5
      ).toBe(true);
    });
  }

  test('명단의 하한미달 줄을 펴면 하한선 줄 하나 아래에 붙고 접으면 표 아래 하한선으로 돌아간다', async ({
    page
  }) => {
    await open(page, CROWDED_AUCTION_ID, 1366);
    const roster = page.locator('[data-slot="roster-panel"]');
    await expect(roster.getByText('하한선 90.000%')).toHaveCount(1);
    await roster.getByRole('button', { name: '하한미달 2곳 보기' }).click();
    await expect(roster.locator('[data-slot="roster-floor-divider"]')).toHaveCount(1);
    await expect(roster.getByText('하한선 90.000%')).toHaveCount(1);
    await roster.getByRole('button', { name: '하한미달 접기' }).click();
    await expect(roster.locator('[data-slot="roster-floor-divider"]')).toHaveCount(0);
    await expect(roster.getByText('하한선 90.000%')).toHaveCount(1);
  });

  test('번호 표지와 오른쪽 내 결과 줄은 가리키거나 초점을 주면 짝이 함께 강조된다', async ({
    page
  }) => {
    await open(page, CROWDED_AUCTION_ID, 1366);
    const result = page.locator('[data-slot="my-result"]').first();
    await result.focus();
    await expect(result).toHaveAttribute('data-active', 'true');
    await expect(page.locator('[data-slot="place-mark"][r="7"]').first()).toBeVisible();
  });

  test('명단 대기 화면은 회색 판 셋을 같은 높이로 두고 명단이 들어오면 판이 흔들리지 않고 바뀐다', async ({
    page
  }) => {
    test.setTimeout(90_000);
    await page.request.get(`${FIXTURE_ORIGIN}${AUCTION_FIXTURE_RESET_PATH}`);
    await open(page, WAITING_AUCTION_ID, 1366);
    const waiting = page.locator('[data-slot="roster-waiting"]');
    await expect(page.locator('[data-slot="roster-waiting-status"]')).toHaveRole('status');
    // 명단을 기다리는 동안 머리 표지는 무엇을 기다리는지 말한다(#1136).
    await expect(page.locator('[data-slot="heading-facts"]')).toContainText('명단 나오기 전');
    const heights = async () =>
      page.evaluate(() =>
        ['value-place-panel', 'floor-spread-panel', 'heading-facts'].map(
          (slot) =>
            document.querySelector(`[data-slot="${slot}"]`)?.getBoundingClientRect().height ?? 0
        )
      );
    const before = await heights();

    await page.request.get(`${FIXTURE_ORIGIN}${ROSTER_ARRIVE_PATH}`);
    await expect(waiting).toHaveCount(0, { timeout: 60_000 });
    await expect(page.locator('[data-slot="value-place-panel"]')).toContainText('90.048%');
    expect(await heights()).toEqual(before);
    await page.request.get(`${FIXTURE_ORIGIN}${AUCTION_FIXTURE_RESET_PATH}`);
  });

  test('1920폭 개찰 뒤 화면은 위 세 칸(업체들이 넣은 값·하한선 둘레·내 결과)과 아래 두 칸(명단·지난 낙찰)으로 선다', async ({
    page
  }) => {
    await open(page, CROWDED_AUCTION_ID, 1920);
    await expect(page.locator('[data-slot="floor-spread-panel"]')).toBeVisible();
    const box = async (selector: string) => {
      const found = await page.locator(selector).first().boundingBox();
      if (found === null) throw new Error(`${selector} 없음`);
      return found;
    };
    const place = await box('[data-slot="value-place-panel"]');
    // 첫 판 제목은 사장님 말로, 단위는 작게 따로 선다(#1136).
    await expect(page.getByRole('heading', { name: '업체들이 넣은 값', level: 2 })).toBeVisible();
    await expect(page.locator('[data-slot="value-place-panel"]')).toContainText(
      '단위: 기초금액 대비 %'
    );
    const spread = await box('[data-slot="floor-spread-panel"]');
    const rail = await box('[aria-label="내 결과"]');
    const roster = await box('[data-slot="roster-panel"]');
    const past = await box('[data-slot="past-awards-mini"]');
    expect(spread.y).toBe(place.y);
    expect(rail.y).toBe(place.y);
    expect(place.x).toBeLessThan(spread.x);
    expect(spread.x).toBeLessThan(rail.x);
    expect(past.y).toBe(roster.y);
    expect(roster.y).toBeGreaterThan(place.y + place.height);
    expect(roster.x).toBe(place.x);
    expect(past.x).toBe(spread.x);
  });

  test('유찰 공고는 유찰 한 덩이와 개찰 시각을 내고 같은 날 공고 줄은 품목·금액 한 줄로 판 안에 든다', async ({
    page
  }) => {
    await open(page, FAILED_AUCTION_ID, 1920);
    const failed = page.locator('[data-slot="failed-state"]');
    await expect(failed).toContainText('유찰이에요');
    await expect(failed).toContainText(/\d+월 \d+일 \d{2}:\d{2} 개찰/u);
    await expect(page.locator('[data-slot="heading-facts"]')).toContainText('유찰');
    // 유찰 공고는 지난 낙찰에 없어 같은 날 이 학교 공고를 그림·표에서 짚는다(core9 시안).
    const past = page.locator('[data-slot="past-awards-mini"]');
    await expect(past.locator('[data-slot="past-awards-table"]')).toContainText('같은 날 공고');
    await expect(past).toContainText(/같은 날 \d{2}:\d{2} 공고/u);
    const sameDay = page.locator('[data-slot="same-day"]');
    await expect(sameDay).toContainText('같은 날 이 학교 공고');
    // 차이 숫자는 무엇과의 차이인지 이름을 달고 개찰 시각·참여 줄 아래 따로 선다(#1136).
    await expect(sameDay).toContainText(/하한선과 차이 [+-]\d+\.\d+%p/u);
    await expect(sameDay).not.toContainText(/참여 \d+곳 · /u);
    // 품목이 없는 공고는 eaT 공고명을 쓰고, 공고명도 모를 때만 `품목 모름`이다.
    await expect(sameDay).toContainText('1월 소액수의 가금류 납품');
    await expect(sameDay).toContainText('품목 모름');
    const overflow = await sameDay
      .locator('a')
      .evaluateAll((links) => links.map((link) => link.scrollWidth - link.clientWidth));
    expect(Math.max(...overflow)).toBeLessThanOrEqual(0);
  });

  for (const width of [400, 1366]) {
    test(`${width}폭 명단 대기 화면도 콘솔 오류·초록 없이 서고 문서를 옆으로 밀지 않는다`, async ({
      page
    }) => {
      const console = collectConsoleErrors(page);
      await page.request.get(`${FIXTURE_ORIGIN}${AUCTION_FIXTURE_RESET_PATH}`);
      await open(page, WAITING_AUCTION_ID, width);
      await expect(page.locator('[data-slot="roster-waiting"]')).toBeVisible();
      await expectNoComputedGreen(page);
      expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
      console.expectNone();
    });
  }
});
