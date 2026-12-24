/**
 * @module 책임: 화면이 375부터 7680(TV 다섯 대)까지 폭이 바뀌어도 꼴 문법(screen-system §4)대로 늘고 주는지 창 폭을 훑어 숫자로 잰다 —
 * 가로 넘침 없음, 내용 바깥 여백 각 20% 이하, 판 안 한 줄의 이웃한 두 글 사이 빈칸이 판 폭의 1/4 이하, 글 문단 960 이하, 줄기로
 * 나뉜 목록 자리끼리 겹침 없음, 이웃한 글끼리 겹침 없음(#971), 그림 범례 글이 정한 칸 높이를 넘지 않음(#998).
 * 기준 폭 몇 개만 재면 그 사이의 실패 구간(예: 곁 칸이 서기 직전)을 건너뛰므로 64px 간격으로 훑는다.
 */
import { expect, test } from '@playwright/test';

import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}10`) });

/**
 * 아직 꼴 문법을 다 갖추지 못한 화면과 규칙, 그 까닭이다. 이 목록은 줄어들기만 한다 — 화면을 지어 규칙을 갖추면 지우고, 새 화면이나
 * 새 규칙을 더하지 않는다. 숫자는 그 규칙을 지키는 창 폭의 끝이다.
 * - margins: 흐름을 아직 줄기로 나누지 않아 본문이 1360에서 멈춘다. 바깥 여백 20%를 그 폭까지만 지킨다.
 * - overflowBelow: 휴대폰 꼴을 아직 짓지 않아 그 폭 아래에서 표가 넘친다(PC 먼저, 사장님 2026-12 결정).
 * - gaps: 칸이 적은 표가 넓은 판을 혼자 채워 이름과 숫자 사이가 빈다. 판 꼴로 판을 나란히 세우는 화면을 지으며 푼다.
 * - collisions: 이웃한 글이 겹친다(바꾸기 전 코드에도 있던 것). overflowBelow 아래의 겹침은 휴대폰 꼴과 함께 갚는다.
 */
/** 본문이 1360에서 멈추는 화면이 바깥 여백 20%를 지키는 마지막 창 폭이다. */
const PENDING_MARGINS_UNTIL = 2240;
type Pending = {
  readonly margins?: number;
  readonly overflowBelow?: number;
  readonly gaps?: boolean;
  readonly collisions?: boolean;
  readonly why: string;
};
const PENDING: Readonly<Record<string, Pending>> = {
  '/review': {
    margins: 4000,
    overflowBelow: 1024,
    why: '판 꼴로 옮겼다(#1073). 사업장별 요약 표 하나는 150rem에서 멈춰 4000 넘는 창의 여백은 달 추이 줄기(#976)가 갚고, 휴대폰 넘침은 #416이 갚는다'
  },
  '/admin': {
    margins: Number.NEGATIVE_INFINITY,
    why: '운영 화면 시험 자료(fixture)가 없어 읽기 실패 칸만 선다. #976이 자료와 함께 잰다'
  },
  '/auctions/9105': {
    overflowBelow: 1024,
    gaps: true,
    collisions: true,
    why: '지난 낙찰 표가 칸을 비율로 나눠 비고, 값 칸 조건 칩·낙찰 업체 이름과 표지가 겹친다(바꾸기 전에도 있음) — #976. 휴대폰은 #416'
  }
};
/** 읽는 글 화면(672)은 바깥 여백 기준의 예외다 — 글을 넓히면 읽기 어렵다(screen-system §4). */
const READING = new Set(['/terms']);
/** 휴대폰·태블릿 폭의 두 줄 꼴은 이름 왼쪽·숫자 오른쪽이 본디 모양이라 줄 안 빈칸은 이 폭부터 잰다. */
const GAPS_FROM = 1024;

// 결과(`/results`)는 홈처럼 펼침판 틀이라 여기에 없다. 창 크기마다의 넘침과 겹침은 `result-windows.spec.ts`가 잰다(#1180).
const ROUTES = [
  '/work',
  '/results/others',
  '/review',
  '/analysis',
  '/analysis/national',
  '/analysis/areas/4901',
  '/auctions/9105',
  '/organizations/42',
  '/admin',
  '/terms'
] as const;

const WIDTHS = Array.from({ length: Math.floor((7680 - 375) / 64) + 1 }, (_unused, index) =>
  Math.min(7680, 375 + index * 64)
).concat([7680]);

type Measure = {
  readonly overflow: number;
  readonly left: number;
  readonly right: number;
  readonly base: number;
  readonly gap: { readonly size: number; readonly panel: number; readonly where: string };
  readonly widestText: number;
  readonly overlaps: number;
  readonly collisions: number;
  readonly collisionText: string;
  readonly legendOverflow: string;
};

for (const path of ROUTES) {
  test(`${path} 화면은 375~7680 어느 폭에서도 넘치지 않고 바깥·줄 안에 큰 빈칸을 남기지 않는다`, async ({
    page
  }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto(path);
    await expect(page.locator('#main-content [data-page-frame] h1').first()).toBeAttached();
    await page.waitForLoadState('networkidle');
    const failures: string[] = [];
    // 목록이 짧아 줄기를 하나도 더 채우지 못하는 날은 펼치지 않고 1360 가운데에 선다(screen-system §4). 그 바깥 여백은 자료 상태라
    // 줄기 없는 화면과 같은 폭까지만 잰다. 줄기로 펼친 경로는 긴 목록(EATBID_FIXTURE_LONG_BOARD)으로 같은 시험을 돌려 잰다.
    const short = (await page.locator('.live-list[data-streams-max="1"]').count()) > 0;
    for (const width of new Set(WIDTHS)) {
      await page.setViewportSize({ width, height: 900 });
      // 그림(SVG)은 폭이 바뀐 뒤 한 번 더 그려진다. 다시 그리는 한가운데를 재지 않게 잠깐 기다린다.
      await page.waitForTimeout(150);
      // 즉시 반영 목록은 줄 높이가 바뀌는 폭에서 줄의 자리를 움직임으로 옮긴다. 느린 러너에서는 움직임이 늦게 시작해, 정한 시간만
      // 기다리면 끝쪽 줄이 목록 아래 단추 위를 지나는 순간을 잰다. 시간이 아니라 움직임이 끝난 것을 보고 잰다.
      await page.waitForFunction(() =>
        [...document.querySelectorAll('.live-list__slot')].every(
          (slot) => slot.getAnimations().length === 0
        )
      );
      const m: Measure = await page.evaluate(() => {
        const frame = document.querySelector('#main-content [data-page-frame]');
        const mainBox = (
          document.querySelector('#main-content') ?? document.body
        ).getBoundingClientRect();
        // oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate 안에서 브라우저로 옮겨 도는 함수라 바깥으로 뺄 수 없다
        const visible = (element: Element) => {
          const box = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return box.width > 0 && box.height > 0 && style.visibility !== 'hidden';
        };
        // 글 상자: 글이 든 맨 끝 요소의 글 범위. 틀 상자로 재면 속이 비어도 통과하므로 보이는 글·그림만 합친다.
        const textBoxes = (root: Element) => {
          const boxes: DOMRect[] = [];
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
            if ((node.textContent ?? '').trim() === '') continue;
            const parent = node.parentElement;
            if (
              parent === null ||
              !visible(parent) ||
              parent.closest('.sr-only,[aria-hidden="true"]') !== null
            )
              continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            const box = range.getBoundingClientRect();
            if (box.width > 0) boxes.push(box);
          }
          for (const graphic of root.querySelectorAll('svg, img, canvas')) {
            if (visible(graphic)) boxes.push(graphic.getBoundingClientRect());
          }
          return boxes;
        };
        // 바깥 범위는 글·그림과 눈에 보이는 판 면(바탕색 있는 칸)을 합친다. 판 면만 있고 속이 빈 경우는 줄 안 빈칸 기준이 잡는다.
        const surfaces = [...(frame?.querySelectorAll('*') ?? [])]
          .filter((element) => {
            const style = getComputedStyle(element);
            return (
              visible(element) &&
              style.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
              style.position !== 'absolute'
            );
          })
          .map((element) => element.getBoundingClientRect());
        const all = frame === null ? [] : [...textBoxes(frame), ...surfaces];
        const left = Math.min(...all.map((box) => box.left));
        const right = Math.max(...all.map((box) => box.right));
        let gap = { size: 0, panel: 1, where: '' };
        for (const row of frame?.querySelectorAll('tbody tr, [role="row"], .work-cols') ?? []) {
          if (!visible(row) || row.querySelector('th[scope="col"], [role="columnheader"]') !== null)
            continue;
          if (row.closest('[aria-hidden="true"]') !== null) continue;
          // 값이 없어 `–`만 선 줄의 빈칸은 자료 상태라 기준 밖이다(screen-system §4).
          const dashOnly = [...row.querySelectorAll('*')].some(
            (cell) => cell.children.length === 0 && (cell.textContent ?? '').trim() === '–'
          );
          if (dashOnly) continue;
          // 같은 공고의 둘째 줄은 공고의 사실(낙찰 값·업체)을 첫 줄에 맡겨 칸을 비운다(core9, #1134). 그 빈칸은 묶음 꼴이라 기준 밖이다.
          if (row.matches('[data-row-continued]')) continue;
          const boxes = textBoxes(row).toSorted((a, b) => a.left - b.left);
          const panel =
            row.closest('[class*="rounded-panel"], section')?.getBoundingClientRect().width ??
            frame?.getBoundingClientRect().width ??
            1;
          // 같은 줄(세로로 겹치는 글)끼리만 잰다 — 좁은 창의 두 줄 꼴에서 윗줄 끝과 아랫줄 끝을 이웃으로 보지 않는다.
          const lines: DOMRect[][] = [];
          for (const box of boxes) {
            const middle = box.top + box.height / 2;
            const line = lines.find((items) => {
              const first = items[0];
              if (first === undefined) return false;
              return (
                Math.abs(first.top + first.height / 2 - middle) <
                Math.max(first.height, box.height) / 2
              );
            });
            if (line === undefined) lines.push([box]);
            else line.push(box);
          }
          for (const line of lines) {
            for (let index = 1; index < line.length; index += 1) {
              const size =
                (line[index]?.left ?? 0) -
                Math.max(...line.slice(0, index).map((box) => box.right));
              if (size / panel > gap.size / gap.panel) {
                gap = {
                  size: Math.round(size),
                  panel: Math.round(panel),
                  where: (row.textContent ?? '').slice(0, 24)
                };
              }
            }
          }
        }
        // 즉시 반영 목록이 줄기로 나뉠 때 두 자리가 한 곳에 겹치면 글이 포개진다(줄기 수별 자리 변수가 어긋난 경우).
        const slots = [...(frame?.querySelectorAll('.live-list__slot') ?? [])]
          .filter((slot) => visible(slot))
          .map((slot) => slot.getBoundingClientRect());
        let overlaps = 0;
        for (let i = 0; i < slots.length; i += 1) {
          for (let j = i + 1; j < slots.length; j += 1) {
            const a = slots[i];
            const b = slots[j];
            if (a === undefined || b === undefined) continue;
            const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (x > 4 && y > 4) overlaps += 1;
          }
        }
        // 이웃한 글이 서로 겹치면(긴 이름이 꺾여 옆 칸 위로 넘침 따위) 읽을 수 없다. 글 조각(줄마다의 상자)끼리 2px 넘게 포개지면
        // 위반이다. 같은 글의 줄끼리는 보지 않는다.
        const fragments: { readonly box: DOMRect; readonly owner: number }[] = [];
        if (frame !== null) {
          const walker = document.createTreeWalker(frame, NodeFilter.SHOW_TEXT);
          let owner = 0;
          for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
            owner += 1;
            if ((node.textContent ?? '').trim() === '') continue;
            const parent = node.parentElement;
            if (parent === null || !visible(parent)) continue;
            if (parent.closest('.sr-only,[aria-hidden="true"]') !== null) continue;
            // 화면 읽개 전용으로 잘라 숨긴 칸(clip-path·1px 상자)은 눈에 보이지 않으니 겹침을 보지 않는다.
            let clipped = false;
            for (
              let up: Element | null = parent;
              up !== null && up !== frame;
              up = up.parentElement
            ) {
              const style = getComputedStyle(up);
              const box = up.getBoundingClientRect();
              const closed =
                up instanceof HTMLDetailsElement && !up.open && parent.closest('summary') === null;
              if (
                closed ||
                style.clipPath !== 'none' ||
                (style.position === 'absolute' && box.width <= 1)
              ) {
                clipped = true;
                break;
              }
            }
            if (clipped) continue;
            // 줄임표로 잘린 글은 잘린 칸 안만 보인다. 글 상자를 overflow로 자르는 조상들의 상자와 겹친 부분으로 줄인다.
            let left = Number.NEGATIVE_INFINITY;
            let right = Number.POSITIVE_INFINITY;
            for (
              let up: Element | null = parent;
              up !== null && up !== frame;
              up = up.parentElement
            ) {
              if (getComputedStyle(up).overflowX === 'visible') continue;
              const clip = up.getBoundingClientRect();
              left = Math.max(left, clip.left);
              right = Math.min(right, clip.right);
            }
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const line of range.getClientRects()) {
              const box = new DOMRect(
                Math.max(line.left, left),
                line.top,
                Math.min(line.right, right) - Math.max(line.left, left),
                line.height
              );
              if (box.width > 0 && box.height > 0) fragments.push({ box, owner });
            }
          }
        }
        const byLeft = fragments.toSorted((a, b) => a.box.left - b.box.left);
        let collisions = 0;
        let collisionText = '';
        for (let i = 0; i < byLeft.length; i += 1) {
          const a = byLeft[i];
          if (a === undefined) continue;
          for (let j = i + 1; j < byLeft.length; j += 1) {
            const b = byLeft[j];
            if (b === undefined || b.box.left >= a.box.right - 2) break;
            if (a.owner === b.owner) continue;
            const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
            const y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
            if (x > 2 && y > 2) {
              collisions += 1;
              if (collisionText === '')
                collisionText = `${Math.round(a.box.left)},${Math.round(a.box.top)}`;
            }
          }
        }
        // 그림 범례 칸은 높이를 글이 아니라 칸 폭이 정한다(screen-system §9.6). 글이 그 높이를 넘으면 그림 위에 얹히므로 넘친 범례를 센다.
        const legendOverflow = [...(frame?.querySelectorAll('[data-slot="plot-legend"] > *') ?? [])]
          .filter((legend) => visible(legend) && legend.scrollHeight > legend.clientHeight + 1)
          .map(
            (legend) =>
              `${legend.getAttribute('aria-label') ?? ''} ${legend.scrollHeight}/${legend.clientHeight}`
          )
          .join(', ');
        let widestText = 0;
        for (const paragraph of frame?.querySelectorAll('p') ?? []) {
          if ((paragraph.textContent ?? '').length < 60 || !visible(paragraph)) continue;
          widestText = Math.max(
            widestText,
            textBoxes(paragraph).reduce((most, box) => Math.max(most, box.width), 0)
          );
        }
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          // 바깥 여백은 본문 칸(#main-content)에서 잰다. 운영 화면의 왼쪽 메뉴처럼 본문 밖 곁 칸은 여백이 아니다.
          left: Math.round(left - mainBox.left),
          right: Math.round(mainBox.right - right),
          base: Math.round(mainBox.width),
          gap,
          widestText: Math.round(widestText),
          overlaps,
          collisions,
          collisionText,
          legendOverflow
        };
      });
      const pending = PENDING[path];
      if (m.overflow > 0 && width >= (pending?.overflowBelow ?? 0))
        failures.push(`${width}: 가로 넘침 ${m.overflow}`);
      const marginsUntil = Math.min(
        pending?.margins ?? Number.POSITIVE_INFINITY,
        short ? PENDING_MARGINS_UNTIL : Number.POSITIVE_INFINITY
      );
      if (!READING.has(path) && width <= marginsUntil) {
        if (m.left > m.base * 0.2) failures.push(`${width}: 왼쪽 바깥 여백 ${m.left}`);
        if (m.right > m.base * 0.2) failures.push(`${width}: 오른쪽 바깥 여백 ${m.right}`);
      }
      if (width >= GAPS_FROM && pending?.gaps !== true && m.gap.size > m.gap.panel / 4)
        failures.push(`${width}: 줄 안 빈칸 ${m.gap.size}/${m.gap.panel} "${m.gap.where}"`);
      if (m.overlaps > 0) failures.push(`${width}: 겹친 목록 자리 ${m.overlaps}`);
      if (
        m.collisions > 0 &&
        pending?.collisions !== true &&
        width >= (pending?.overflowBelow ?? 0)
      )
        failures.push(`${width}: 겹친 글 ${m.collisions}곳(${m.collisionText})`);
      if (m.legendOverflow !== '') failures.push(`${width}: 범례 넘침 ${m.legendOverflow}`);
      if (m.widestText > 960) failures.push(`${width}: 글 한 줄 ${m.widestText}`);
    }
    expect(failures, `${path} 꼴 문법 위반`).toEqual([]);
  });
}

/**
 * 그림을 짚으면 범례 숫자가 짚은 값으로 바뀌어 글 폭이 달라진다(§9.6). 칸 높이는 글이 아니라 칸 폭이 정하므로, 짚은 상태에서도 범례 글이
 * 칸 높이를 넘지 않는지 같은 폭들에서 잰다. 화면 안 그림과 크게 보기 판 안 그림을 따로 잰다. 짚기는 그림 틀에 초점을 두고 방향키로 한다 —
 * 짚은 자리는 폭을 바꿔도 남는다. 짚기가 실패하면 기본 범례만 재고 통과하므로 범례 글이 실제로 바뀌었는지 먼저 본다.
 */
const PICKED_PLOTS = [
  { path: '/analysis', plot: /분포 그래프예요/, label: '낙찰 값 분포 범례' },
  { path: '/analysis?chart=curve', plot: /누적 곡선 그래프예요/, label: '누적 곡선 범례' },
  {
    path: '/organizations/42',
    plot: '방향키로 점을 옮기면 공고마다 낙찰 값을 읽어 줘요',
    label: '지난 공고 범례'
  }
] as const;

for (const { path, plot, label } of PICKED_PLOTS) {
  for (const big of [false, true] as const) {
    const where = big ? '크게 보기 판' : '화면';
    test(`${path} ${where} 그림 범례는 짚은 값으로 글이 바뀌어도 375~7680 어느 폭에서도 칸 높이를 넘지 않는다`, async ({
      page
    }) => {
      test.setTimeout(300_000);
      await page.setViewportSize({ width: 1366, height: 900 });
      await page.goto(big ? `${path}${path.includes('?') ? '&' : '?'}big=1` : path);
      await page.waitForLoadState('networkidle');
      const scope = big ? page.getByRole('dialog') : page;
      const failures: string[] = [];
      const legend = scope.getByRole('group', { name: label });
      const target = scope.getByRole('group', { name: plot });
      await expect(target).toBeVisible();
      const before = await legend.textContent();
      // 처음 짚는 자리와 끝 자리(내 점이 있으면 대개 내 점)를 따로 잰다 — 바뀌는 줄이 다르다.
      for (const key of ['Home', 'End'] as const) {
        // 분포 막대는 ECharts를 나중에 받아(동적 import) 짚을 대상이 그 뒤에 생긴다 — 그 전에 누른 Home은 할 일이 없다. 대상이
        // 생길 때까지 초점과 키를 다시 보내고, 끝내 범례가 안 바뀌면 그대로 실패한다(단언은 그대로).
        await expect(async () => {
          await target.focus();
          await page.keyboard.press(key);
          await expect(legend).not.toHaveText(before ?? '', { timeout: 1_000 });
        }, `${key}로 짚은 값이 범례에 서야 한다`).toPass({ timeout: 15_000 });
        for (const width of new Set(WIDTHS.filter((_unused, index) => index % 2 === 0))) {
          await page.setViewportSize({ width, height: 900 });
          await page.waitForTimeout(150);
          const over = await legend.evaluate((element) =>
            element.scrollHeight > element.clientHeight + 1
              ? `${element.scrollHeight}/${element.clientHeight}`
              : ''
          );
          if (over !== '') failures.push(`${key} ${width}: 짚은 범례 넘침 ${over}`);
        }
        await page.setViewportSize({ width: 1366, height: 900 });
      }
      expect(failures, `${path} ${where} 짚은 범례`).toEqual([]);
    });
  }
}
