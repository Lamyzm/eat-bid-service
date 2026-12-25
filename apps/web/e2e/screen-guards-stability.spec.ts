/**
 * @module 책임: 화면을 옮겨 갈 때와 화면 안에서 고를 때 칸이 흔들리지 않는지 프로덕션 build에서 프레임마다 잰다(#1166).
 *
 * 운영 실측(2026-12-20): 넣을 공고 → 결과를 누르면 머리띠가 0.9초 동안 x=123 → 691px로 튀었다(불러오는 동안 틀이 화면별 넓이를
 * 잃음). 스크롤바가 생기고 사라지며 10px도 흔들렸다. 심화 분석 전국에서 경남·경북·강원을 누르면 문서 높이가 1307 → 1333 → 1453 →
 * 1307px로 바뀌었다. 다 뜬 화면 사진으로는 보이지 않는 결함이라 셋을 함께 잰다:
 * - 머리띠 위치 — 화면 틀(`data-page-frame`)의 첫 칸 왼쪽 x. 새 화면의 뼈대가 선 뒤로는 다 뜬 화면과 같아야 한다.
 * - 보이는 폭(`clientWidth`) — 스크롤바가 생기고 사라지면 바뀐다. 옮기는 내내 같아야 한다.
 * - CLS와 문서 높이 — 고르기 전후와 그 사이 모든 프레임이 같아야 한다.
 * 홈의 칸을 펼친 주소로 바로 열 때 본문이 밀리지 않는지도 여기서 잰다(#1355).
 */
import { expect, test, type Page } from '@playwright/test';

import { HOME_TILES } from './support/home/home-page';
import {
  compareWithBaseline,
  describeComparison,
  readScreenGuardBaseline,
  recordFound
} from './support/screen-guard-baseline';
import {
  MAIN_MENU,
  countDelayedTiles,
  delayLateStyles,
  delayTileContents,
  forwardApi,
  openGuardScreen,
  waitForScreenSettled
} from './support/screen-guard-screens';

const baseline = readScreenGuardBaseline();

test.beforeEach(async ({ context }) => {
  await forwardApi(context, String(test.info().config.metadata.fixtureOrigin));
});
/** 넓게 설정을 잃는 결함은 넓은 창에서만 크게 보인다. PC 기본 폭과 넓은 폭 둘을 본다. */
const WIDTHS = [1366, 2560] as const;
/** 위치를 같다고 볼 허용 오차(px). 글꼴 부드럽게 그리기의 반 픽셀만 넘긴다. */
const TOLERANCE = 0.5;

type Sample = {
  readonly t: number;
  readonly path: string;
  readonly width: number;
  readonly height: number;
  readonly frame: string | null;
  readonly fresh: boolean;
  readonly headX: number | null;
};

/** 프레임마다 위치를 적는 기록기를 건다. 클라이언트 이동은 문서를 바꾸지 않으므로 한 번 건 기록기가 이동 내내 산다. */
async function startRecorder(page: Page): Promise<void> {
  await page.evaluate(() => {
    const target = window as unknown as {
      eatbidGuardSamples: unknown[];
      eatbidGuardStop?: boolean;
      eatbidGuardCls: number;
    };
    target.eatbidGuardSamples = [];
    target.eatbidGuardStop = false;
    target.eatbidGuardCls = 0;
    // 지금 틀을 표시해 두면 새 화면의 틀(뼈대 포함)과 가를 수 있다.
    // Cache Components는 지난 화면을 #main-content 밖에 숨긴 채 보존한다. 보이는 틀만 표시해야 다시 드러난 사본도 새 화면으로 읽힌다.
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate 안에서만 돌아 바깥으로 옮길 수 없다.
    const visibleFrame = (): Element | null => {
      for (const frame of document.querySelectorAll('#main-content [data-page-frame]')) {
        const rect = frame.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) return frame;
      }
      return null;
    };
    for (const frame of document.querySelectorAll('[data-guard-old]'))
      frame.removeAttribute('data-guard-old');
    visibleFrame()?.setAttribute('data-guard-old', '');
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[])
        if (!entry.hadRecentInput) target.eatbidGuardCls += entry.value;
    }).observe({ type: 'layout-shift', buffered: false });
    const tick = () => {
      if (target.eatbidGuardStop) return;
      const frame = visibleFrame();
      let head: Element | null = null;
      for (const child of frame?.children ?? []) {
        const rect = child.getBoundingClientRect();
        if (rect.width > 2 && rect.height > 2) {
          head = child;
          break;
        }
      }
      target.eatbidGuardSamples.push({
        t: performance.now(),
        path: location.pathname,
        width: document.documentElement.clientWidth,
        height: document.documentElement.scrollHeight,
        frame:
          frame === null
            ? null
            : `${frame.getAttribute('data-page-frame')}${frame.hasAttribute('data-page-streams') ? '+streams' : ''}`,
        fresh: frame !== null && !frame.hasAttribute('data-guard-old'),
        headX: head === null ? null : head.getBoundingClientRect().left
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function stopRecorder(page: Page): Promise<{ samples: readonly Sample[]; cls: number }> {
  return page.evaluate(() => {
    const target = window as unknown as {
      eatbidGuardSamples: Sample[];
      eatbidGuardStop?: boolean;
      eatbidGuardCls: number;
    };
    target.eatbidGuardStop = true;
    return { samples: target.eatbidGuardSamples, cls: target.eatbidGuardCls };
  });
}

/** 기록에서 흔들림을 찾는다. 빈 배열이면 흔들리지 않았다. */
function navigationShifts(samples: readonly Sample[]): readonly string[] {
  const problems: string[] = [];
  const widths = new Set(samples.map((sample) => sample.width));
  if (widths.size > 1) problems.push(`보이는 폭이 ${[...widths].join(' → ')}px로 바뀜(스크롤바)`);
  const fresh = samples.filter((sample) => sample.fresh && sample.headX !== null);
  const last = fresh.at(-1);
  if (last === undefined) return problems;
  const jumps = fresh.filter(
    (sample) => Math.abs((sample.headX ?? 0) - (last.headX ?? 0)) > TOLERANCE
  );
  if (jumps.length > 0) {
    const first = jumps[0]!;
    const span = Math.round((jumps.at(-1)!.t - first.t) * 10) / 10;
    problems.push(
      `머리띠 x가 ${Math.round(first.headX ?? 0)} → ${Math.round(last.headX ?? 0)}px로 튐(${span}ms, 틀 ${first.frame} → ${last.frame})`
    );
  }
  return problems;
}

for (const width of WIDTHS) {
  test(`위 메뉴로 화면을 옮겨 갈 때 머리띠와 보이는 폭이 흔들리지 않는다 (${width}px)`, async ({
    page
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 900 });
    await openGuardScreen(page, '/work');
    const found: string[] = [];
    const messages: string[] = [];
    const sequence = [...MAIN_MENU.slice(1), MAIN_MENU[0]!];
    let from = '넣을 공고';
    for (const menu of sequence) {
      await startRecorder(page);
      await page
        .getByRole('navigation', { name: '주 메뉴' })
        .getByRole('link', { name: menu.label })
        .click();
      await expect(page).toHaveURL(menu.path);
      await waitForScreenSettled(page);
      await page.waitForTimeout(300);
      const { samples, cls } = await stopRecorder(page);
      const problems = [...navigationShifts(samples)];
      if (cls > 0.001) problems.push(`CLS ${cls.toFixed(3)}`);
      if (problems.length > 0) {
        found.push(`${width}|${from}→${menu.label}`);
        messages.push(`${from} → ${menu.label}: ${problems.join(', ')}`);
      }
      from = menu.label;
    }
    recordFound('shift-navigation', found);
    const comparison = compareWithBaseline(found, baseline['shift-navigation'] ?? [], `${width}|`);
    const failure = describeComparison('shift-navigation', comparison);
    expect(failure === '', `${failure}\n잰 흔들림:\n${messages.join('\n')}`).toBe(true);
  });
}

for (const { id, name } of HOME_TILES) {
  test(`홈의 ${name} 칸을 펼친 채 열어도 흔들리지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 680 });
    // 글꼴이 도착하는 때는 실행마다 달라, 그때 생기는 밀림까지 세면 결과가 실행마다 바뀐다. 글꼴을 막고 CSS와 이어받기가 만드는 밀림만 센다.
    await page.route('**/*.woff2', (route) => route.abort());
    // 첫 그림부터 세야 하므로 화면을 열기 전에 건다.
    await page.addInitScript(() => {
      const target = window as unknown as { eatbidGuardShifts: { value: number; at: string[] }[] };
      target.eatbidGuardShifts = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & {
          value: number;
          sources: { node: Node | null }[];
        })[]) {
          const moved = entry.sources.map(({ node }) =>
            node instanceof Element ? node : (node?.parentElement ?? null)
          );
          // 위 머리의 밀림은 어느 화면에서나 같아 이 시험이 아니라 머리의 일이다. 모두 머리 안에서 밀렸을 때만 뺀다.
          const isHeaderOnly =
            moved.length > 0 &&
            moved.every((element) => element?.closest('[data-slot="workspace-header"]'));
          if (isHeaderOnly) continue;
          target.eatbidGuardShifts.push({
            value: entry.value,
            at: moved.map((element) =>
              element === null
                ? '사라진 요소'
                : (element.closest('[data-slot]')?.getAttribute('data-slot') ?? '이름 없음')
            )
          });
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await delayTileContents(page);
    await delayLateStyles(page, `/home?open=${id}`);
    await openGuardScreen(page, `/home?open=${id}`);
    await expect(page.locator(`[data-tile="${id}"]`)).toHaveAttribute('data-expanded');
    expect(await countDelayedTiles(page), '뼈대부터 보인 칸').toBeGreaterThan(0);
    // 마지막 그림의 밀림은 그 다음 프레임에 알려 온다.
    const shifts = await page.evaluate(async () => {
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve)))
      );
      return (window as unknown as { eatbidGuardShifts: { value: number; at: string[] }[] })
        .eatbidGuardShifts;
    });
    expect(shifts, '밀린 크기와 자리').toEqual([]);
  });
}

/** 심화 분석 전국에서 시도를 바꿀 때 누르는 이름이다(운영 실측 순서). */
const REGIONS = ['경남', '경북', '강원'] as const;
/** 고를 때 서버 응답을 늦추는 시간이다. 운영 심화 분석 응답(1초 남짓)보다 짧게 두어 시험 시간을 묶는다. */
const SELECTION_RESPONSE_DELAY_MILLISECONDS = 600;

test('심화 분석 전국에서 시도를 바꿔 골라도 문서 높이와 칸이 흔들리지 않는다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/analysis/national');
  await waitForScreenSettled(page);
  // fixture는 바로 답해 불러오는 동안의 모양이 한 프레임도 안 남는다. 운영처럼 응답을 늦춰야 고르는 동안 칸이 줄었다 느는 흔들림이 보인다.
  await page.route(
    (url) => url.pathname.startsWith('/api/') || url.searchParams.has('_rsc'),
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, SELECTION_RESPONSE_DELAY_MILLISECONDS));
      await route.fallback();
    }
  );
  const found: string[] = [];
  const messages: string[] = [];
  const map = page.getByRole('group', { name: /시도별 낙찰 공고 지도/ });
  for (const region of REGIONS) {
    const target = map.getByRole('button', { name: new RegExp(`^${region}`) }).first();
    await expect(target, `지도에서 ${region}을 찾지 못했습니다`).toBeVisible();
    await startRecorder(page);
    await target.click();
    // 고른 시도의 시군구 판이 섰는지 본다 — 누름이 아무것도 바꾸지 않았는데 "흔들림 없음"으로 통과하지 않게.
    await expect(page.getByRole('heading', { name: `${region} 시군구` })).toBeVisible();
    await waitForScreenSettled(page);
    await page.waitForTimeout(300);
    const { samples, cls } = await stopRecorder(page);
    const heights = [...new Set(samples.map((sample) => sample.height))];
    const problems: string[] = [];
    if (heights.length > 1) problems.push(`문서 높이 ${heights.join(' → ')}px`);
    const widths = new Set(samples.map((sample) => sample.width));
    if (widths.size > 1) problems.push(`보이는 폭 ${[...widths].join(' → ')}px`);
    if (cls > 0.001) problems.push(`CLS ${cls.toFixed(3)}`);
    if (problems.length > 0) {
      found.push(`/analysis/national|${region}`);
      messages.push(`${region}: ${problems.join(', ')}`);
    }
  }
  recordFound('shift-selection', found);
  const comparison = compareWithBaseline(
    found,
    baseline['shift-selection'] ?? [],
    '/analysis/national|'
  );
  const failure = describeComparison('shift-selection', comparison);
  expect(failure === '', `${failure}\n잰 흔들림:\n${messages.join('\n')}`).toBe(true);
});
