/**
 * @module 책임: 새 홈(`/home`, #1179)의 누르는 줄과 그림을 자리로 확인한다 — 줄 어디를 눌러도 그 줄이 골라지는지, 누를 높이가 32px 이상인지, 글이 칸 밖으로
 * 나가거나 쪼개지지 않는지, 그림의 선이 모두 그려지는지, 편 목록이 초점을 빼앗지 않는지. 숫자와 여닫기는 `home-screen.spec.ts`·`home-tiles.spec.ts`가 본다.
 */
import { expect, test, type Locator } from '@playwright/test';

import { frame, openHome, pickBusiness, settled, sheet, pressTile } from './support/home/home-page';
import { percent, recountDay, sourceOf } from './support/home/recount';

/** 누르는 것의 최소 높이다(screen-system §11). */
const TOUCH = 32;
const LAPTOP = { width: 1366, height: 633 } as const;
const SMALL_LAPTOP = { width: 1280, height: 585 } as const;
const PHONE = { width: 390, height: 664 } as const;

/** 줄마다 높이와, 줄 안 여러 점을 눌렀을 때 그 줄의 단추가 받지 않는 점이다. */
function pressAreas(rows: Locator) {
  return rows.evaluateAll((all) =>
    all.map((row) => {
      row.scrollIntoView({ block: 'center' });
      const button = row.querySelector('button');
      const { left, top, width, height } = row.getBoundingClientRect();
      const missed = [0.02, 0.2, 0.4, 0.6, 0.8, 0.98].flatMap((x) =>
        [0.1, 0.35, 0.65, 0.9].flatMap((y) => {
          const hit = document.elementFromPoint(left + width * x, top + height * y);
          return button?.contains(hit) ? [] : [`${row.textContent?.slice(0, 12)} ${x},${y}`];
        })
      );
      return { height, missed };
    })
  );
}

for (const size of [LAPTOP, SMALL_LAPTOP, PHONE]) {
  test.describe(`${size.width}×${size.height}`, () => {
    test.use({ viewport: size });

    test('eatbid 값이었다면 낙찰 칸의 공고 줄은 어디를 눌러도 그 공고를 고르고, 달 단추까지 누를 높이가 32px 이상이다', async ({
      page
    }) => {
      await openHome(page, { search: '?open=missed' });
      const rows = sheet(page)
        .getByRole('row')
        .filter({ has: page.getByRole('button') });
      await expect(rows.nth(3)).toBeAttached();
      const areas = await pressAreas(rows);
      for (const { height, missed } of areas.slice(0, 4)) {
        expect(missed).toEqual([]);
        expect(height).toBeGreaterThanOrEqual(TOUCH);
      }
      const months = frame(page, 'missed')
        .getByRole('group', { name: '달마다 낙찰 건수' })
        .getByRole('button');
      await expect(months).toHaveCount(12);
      for (const month of await months.all())
        expect((await month.boundingBox())!.height).toBeGreaterThanOrEqual(TOUCH);
    });

    test('순위 칸의 업체 줄은 누를 높이가 32px 이상이고, 열 줄과 내 사업장이 겹치지 않는다', async ({
      page
    }) => {
      await openHome(page, { search: '?open=rank' });
      const bars = sheet(page)
        .getByRole('listitem')
        .filter({ has: page.locator('button[aria-pressed]') });
      const areas = await pressAreas(bars);
      expect(areas).toHaveLength(10);
      for (const { height, missed } of areas) {
        expect(missed).toEqual([]);
        expect(height).toBeGreaterThanOrEqual(TOUCH);
      }
      const last = await bars.last().boundingBox();
      const own = await page.getByRole('list', { name: '내 사업장 순위' }).boundingBox();
      expect(own!.y).toBeGreaterThanOrEqual(last!.y + last!.height);
    });

    test('순위 칸의 달 단추는 단추 사이의 틈을 눌러도 가까운 달을 고른다', async ({ page }) => {
      await openHome(page, { search: '?open=rank' });
      const missed = await frame(page, 'rank')
        .getByRole('group', { name: '어느 달까지 볼지' })
        .evaluate((group) => {
          const { left, width, top, height } = group.getBoundingClientRect();
          const points = Array.from({ length: Math.floor(width) }, (_, x) => x + 0.5);
          return points.filter(
            (x) => !document.elementFromPoint(left + x, top + height / 2)?.closest('button')
          );
        });
      expect(missed).toEqual([]);
    });

    test('달력의 날마다 글이 칸 안에 들고, 새 결과가 있는 날에는 점이 하나만 선다', async ({
      page
    }) => {
      await openHome(page, {
        account: `10-usual-${crypto.randomUUID().slice(0, 8)}`,
        search: '?open=results'
      });
      const cells = frame(page, 'results').locator('button[data-slot="calendar-day"]');
      // 어디까지 확인했는지는 화면이 뜬 뒤 계정에서 읽는다.
      await expect(cells.and(page.getByRole('button', { name: /새 결과/ })).first()).toBeVisible();
      const days = await cells.evaluateAll((all) =>
        all.map((day) => {
          const cell = day.getBoundingClientRect();
          const shown = [...day.querySelectorAll('span')].filter(
            (part) => part.getClientRects().length > 0
          );
          return {
            name: day.getAttribute('aria-label') ?? '',
            height: cell.height,
            outside: shown
              .filter((part) => {
                const box = part.getBoundingClientRect();
                return (
                  box.left < cell.left - 0.5 ||
                  box.right > cell.right + 0.5 ||
                  box.top < cell.top - 0.5 ||
                  box.bottom > cell.bottom + 0.5
                );
              })
              .map((part) => part.textContent),
            dots: shown.filter((part) => part.dataset['slot']?.endsWith('-dot')).length
          };
        })
      );
      expect(days.flatMap(({ outside }) => outside)).toEqual([]);
      for (const { name, height } of days) expect(height, name).toBeGreaterThanOrEqual(TOUCH);
      const fresh = days.filter(({ name }) => name.includes('새 결과'));
      expect(fresh.length).toBeGreaterThan(0);
      for (const day of days) expect(day.dots, day.name).toBe(fresh.includes(day) ? 1 : 0);
    });
  });
}

test.describe('휴대폰에서 공고 줄 펴기', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: PHONE });
  test('손가락으로 막대를 눌러도 줄이 펴지고 말풍선은 뜨지 않는다', async ({ page }) => {
    await openHome(page, { search: '?open=results' });
    // 표는 사업장 여러 곳이 넣은 공고에만 선다.
    const line = sheet(page)
      .getByRole('listitem')
      .filter({ has: page.locator('[data-tip]'), hasText: /내 사업장 \d+곳/ })
      .first();
    await line.locator('[data-tip]').last().tap({ force: true });
    await expect(line.getByRole('button')).toHaveAttribute('aria-expanded', 'true');
    await expect(line.getByRole('table')).toBeVisible();
    await expect(page.locator('[data-slot="tooltip-content"]')).toHaveCount(0);
  });
});

test('휴대폰의 접힌 판에서 묶음과 공고 줄과 순위 줄은 누를 자리가 44px 이상이고, 시각은 높이가 44px 이상이며 누르면 그 시각의 학교가 나온다', async ({
  page
}) => {
  await page.setViewportSize(PHONE);
  await openHome(page);
  const hours = frame(page, 'clock').getByRole('group', { name: '마감 시각마다 공고 수' });
  const missed = frame(page, 'missed');
  // 한 시간의 간격이 44px보다 좁아 구슬의 폭은 이웃 시각까지다. 이웃과 겹치면 옆 시각이 눌린다.
  const beads = await hours.locator('[data-slot="hour-bead"]').evaluateAll((all) =>
    all.map((bead) => {
      const { left, right, height } = bead.getBoundingClientRect();
      return { left, right, height };
    })
  );
  expect(beads.length).toBeGreaterThan(1);
  for (const [index, { left, right, height }] of beads.entries()) {
    expect(height).toBeGreaterThanOrEqual(44);
    expect(right - left).toBeGreaterThanOrEqual(TOUCH);
    expect(left).toBeGreaterThanOrEqual((beads[index - 1]?.right ?? 0) - 0.5);
  }
  const targets = [
    missed.getByRole('group', { name: '내 값과 eatbid 값 비교' }).getByRole('button'),
    missed.locator('[data-slot="compare-row"]'),
    frame(page, 'rank').locator('[data-slot="tile-pick"]')
  ];
  for (const target of targets) {
    await expect(target.first()).toBeVisible();
    for (const { width, height } of await target.evaluateAll((all) =>
      all
        // 칸 높이에 들어가지 않는 줄은 그리지 않는다.
        .filter((element) => element.checkVisibility())
        .map((element) => element.getBoundingClientRect())
        .map(({ width, height }) => ({ width, height }))
    )) {
      expect(width).toBeGreaterThanOrEqual(44);
      expect(height).toBeGreaterThanOrEqual(44);
    }
  }
  // 사업장 고르기는 글줄보다 누를 자리가 위아래로 넓다.
  const picker = page.getByRole('button', { name: /^사업장 고르기/ }).filter({ visible: true });
  expect(
    await picker.evaluate((button) => {
      const { left, top, width, height } = button.getBoundingClientRect();
      return [-21, 21].every((from) =>
        button.contains(document.elementFromPoint(left + width / 2, top + height / 2 + from))
      );
    })
  ).toBe(true);
  const { nextHour, at } = recountDay(10);
  await hours.getByRole('button', { name: new RegExp(`^${nextHour}시 `) }).click();
  const notices = page.getByRole('dialog').getByRole('link');
  await expect(notices).toHaveCount(at(nextHour!));
  for (const notice of await notices.all())
    expect((await notice.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test('좁은 창에서도 달력의 날에 낙찰 건수가 보인다', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 750 });
  await openHome(page, { search: '?open=results' });
  await expect(
    frame(page, 'results').locator('[data-slot="calendar-day-won"]').first()
  ).toBeVisible();
});

test('내 사업장 순위를 편 채 사업장을 바꿨다 되돌려도 초점은 사업장 고르기에 남는다', async ({
  page
}) => {
  await page.setViewportSize(LAPTOP);
  await openHome(page, { search: '?open=rank' });
  await page.getByRole('button', { name: '내 사업장 7곳 더 보기' }).click();
  await expect(sheet(page).getByRole('button', { name: '접기' })).toBeFocused();
  await pickBusiness(page, '온누리미트');
  await expect(sheet(page).getByRole('button', { name: '접기' })).toHaveCount(0);
  await pickBusiness(page, /^전체 사업장/);
  await expect(sheet(page).getByRole('button', { name: '접기' })).toBeVisible();
  await expect(page.getByRole('button', { name: /사업장 고르기, 전체/ })).toBeFocused();
});

test('순위가 바뀌어 고른 업체가 상위 열 곳을 드나들어도 목록이 위아래로 움직이지 않는다', async ({
  page
}) => {
  await page.setViewportSize(LAPTOP);
  await openHome(page, { search: '?open=rank' });
  const bars = sheet(page).locator('button[aria-pressed]');
  const link = sheet(page).getByRole('link', { name: /보기$/ });
  await bars.last().click();
  await expect(link).toBeVisible();
  const list = sheet(page).locator('ol');
  const placed = await list.boundingBox();
  await frame(page, 'rank')
    .getByRole('button', { name: / 1월$/ })
    .click();
  await expect(link).toHaveCount(0);
  expect((await list.boundingBox())!.y).toBe(placed!.y);
});

test.describe('그림', () => {
  test('넓은 모니터에서 달력이 왼쪽 자리의 아래까지 찬다', async ({ page }) => {
    await openHome(page, { search: '?open=results' });
    const side = frame(page, 'results').locator('[data-slot="tile-side"]');
    for (const width of [2560, 3440]) {
      await page.setViewportSize({ width, height: 1305 });
      await settled(page);
      const { empty, height } = await side.evaluate((node) => {
        const area = node.getBoundingClientRect();
        const last = [...node.querySelectorAll('[data-slot="calendar-day"]')].at(-1)!;
        const inner = area.bottom - parseFloat(getComputedStyle(node).paddingBottom);
        return { empty: inner - last.getBoundingClientRect().bottom, height: area.height };
      });
      expect(empty, `${width}`).toBeLessThan(height * 0.1);
    }
  });

  test('사업장 두 곳이 넣은 공고의 값 자에는 eatbid 값이 낙찰인 곳의 이름과 값이 적히고, 다른 곳은 점을 짚으면 나온다', async ({
    page
  }) => {
    await page.setViewportSize(LAPTOP);
    const notice = sourceOf(10)
      .filter(({ stage, bids }) => stage === 'awarded' && bids.length === 2)
      .toSorted((left, right) => right.day.localeCompare(left.day));
    await openHome(page, { search: '?open=missed' });
    const head = sheet(page).locator('[data-slot="tile-sheet-head"]');
    const school = (await sheet(page).getByRole('heading').textContent())?.trim() ?? '';
    // 같은 날 같은 학교의 공고가 여럿일 수 있어 낙찰 값까지 견준다.
    const winning = (await head.innerText()).replaceAll(/\s/g, '');
    const { bids, floor, rival } = notice.find(
      ({ school: name, rival: { rate } }) => name === school && winning.includes(percent(rate))
    )!;
    // `eatbid 값만 낙찰`의 공고라 eatbid 값이 하한과 낙찰 값 사이인 사업장을 말한다. 아래 표의 줄도 그 사업장이다.
    const isWon = ({ values: { k2 } }: (typeof bids)[number]) =>
      k2 !== null && k2 >= floor && k2 <= rival.rate;
    const named = bids.find(isWon)!;
    const other = bids.find((bid) => bid !== named)!;
    expect(bids.filter(isWon)).toEqual([named]);
    // 이름은 표의 줄이 아니라 그림 위에서 읽혀야 한다. 표에는 값만 있고 이름이 없다.
    const label = head
      .locator('span', { hasText: percent(named.rate) })
      .filter({ hasText: /[가-힣]/ })
      .last();
    await expect(label).toHaveText(new RegExp(`^[가-힣]{3,}${percent(named.rate)}$`));
    await expect(head).not.toContainText(percent(other.rate));
    await head.locator(`[data-tip$=" ${percent(other.rate)}"]`).hover({ force: true });
    await expect(page.locator('[data-slot="tooltip-content"]')).toContainText(percent(other.rate));
  });

  test('이번 달 칸은 새로고침하든 눌러 펼치든 자료 판이 빈 채로 보이는 순간이 없다', async ({
    page
  }) => {
    await page.setViewportSize(LAPTOP);
    // 그림마다 판을 본다. 머리는 섰는데 줄도 뼈대도 없으면 빈 판이다.
    await page.addInitScript(() => {
      const seen = { empty: 0, filled: 0 };
      Object.assign(window, { sheetFrames: seen });
      const look = () => {
        const board = document.querySelector('[data-expanded] [data-slot="tile-sheet"]');
        if (board?.querySelector('h3')?.textContent) {
          if (board.querySelector('li, [data-slot="skeleton"]')) seen.filled += 1;
          else seen.empty += 1;
        }
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    const frames = () =>
      page.evaluate(
        () => (window as unknown as { sheetFrames: { empty: number; filled: number } }).sheetFrames
      );
    await openHome(page, { search: '?open=results' });
    await expect(sheet(page).getByRole('listitem').first()).toBeVisible();
    expect(await frames()).toMatchObject({ empty: 0 });
    await openHome(page);
    for (let round = 0; round < 2; round += 1) {
      await pressTile(page, 'results');
      await expect(sheet(page).getByRole('listitem').first()).toBeVisible();
      await pressTile(page, 'results');
      await expect(page.locator('[data-expanded]')).toHaveCount(0);
    }
    const { empty, filled } = await frames();
    expect(empty).toBe(0);
    expect(filled).toBeGreaterThan(0);
  });

  test('휴대폰의 eatbid 값이었다면 낙찰 칸은 달마다 건수와 이름을 한 줄에 쓴다', async ({
    page
  }) => {
    await page.setViewportSize(PHONE);
    await openHome(page);
    const broken = await frame(page, 'missed')
      .getByRole('listitem')
      .locator('[data-slot="pair-over"], [data-slot="pair-month"]')
      .evaluateAll((all) =>
        all.flatMap((part) => {
          const range = document.createRange();
          range.selectNodeContents(part);
          // 글을 감싼 상자도 네모 하나로 나오므로 네모가 아니라 줄의 자리를 센다.
          const tops = [...range.getClientRects()].map(({ top }) => Math.round(top));
          return new Set(tops).size > 1 ? [part.textContent] : [];
        })
      );
    expect(broken).toEqual([]);
  });

  test('순위 칸의 그림은 상위 열 곳과 내 사업장 열 곳의 선을 모두 색으로 긋는다', async ({
    page
  }) => {
    await page.setViewportSize(LAPTOP);
    await openHome(page, { search: '?open=rank' });
    const strokes = await frame(page, 'rank')
      .locator('polyline')
      .evaluateAll((all) => all.map((line) => getComputedStyle(line).stroke));
    expect(strokes).toHaveLength(20);
    expect(strokes).not.toContain('none');
  });
});
