/**
 * @module 책임: 새 홈(`/home`, #1179)의 누르는 줄과 그림을 자리로 확인한다 — 줄 어디를 눌러도 그 줄이 골라지는지, 누를 높이가 32px 이상인지, 글이 칸 밖으로
 * 나가거나 쪼개지지 않는지, 그림의 선이 모두 그려지는지, 편 목록이 초점을 빼앗지 않는지. 숫자와 여닫기는 `home-screen.spec.ts`·`home-tiles.spec.ts`가 본다.
 */
import { expect, test, type Locator } from '@playwright/test';

import { frame, openHome, pickBusiness, sheet } from './support/home/home-page';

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

    test('놓쳤지만 칸의 방식 줄은 어디를 눌러도 그 방식을 고르고, 누를 높이가 32px 이상이다', async ({
      page
    }) => {
      await openHome(page, { search: '?open=missed' });
      const areas = await pressAreas(
        frame(page, 'missed')
          .locator('[data-slot="tile-side"]')
          .getByRole('row')
          .filter({ has: page.getByRole('button') })
      );
      expect(areas).toHaveLength(4);
      for (const { height, missed } of areas) {
        expect(missed).toEqual([]);
        expect(height).toBeGreaterThanOrEqual(TOUCH);
      }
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
  test('휴대폰의 놓쳤지만 칸은 달마다 건수를 한 줄에 쓴다', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await openHome(page);
    const broken = await frame(page, 'missed')
      .getByRole('listitem')
      .locator('span:not(.sr-only)')
      .evaluateAll((all) =>
        all.flatMap((part) => {
          const range = document.createRange();
          range.selectNodeContents(part);
          return range.getClientRects().length > 1 ? [part.textContent] : [];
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
