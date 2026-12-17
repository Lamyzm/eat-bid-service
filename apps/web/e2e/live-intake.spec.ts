/**
 * @module 책임: 수집 즉시 반영 부품(live-intake)을 실제 Chromium 배치에 올려, 새 줄이 끼어도 아래 줄이 밀리지 않는지(layout shift 0)와
 * 멈춤·대기열·초점 유지·`reload` 배너가 사용자 눈에 맞게 움직이는지 본다(#918). 화면(W2·R2)이 아직 꽂기 전이라 부품 조립을 `bun build`로
 * 묶어 빈 쪽에 올린다 — 앱 CSS 대신 부품의 `live-list.css`만 실린다. 자리 규칙이 그 파일에 있으므로 흔들림 판정에는 충분하다.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

const STAGE_DIR = path.join('test-results', 'live-intake-stage');
let stage: { readonly js: string; readonly css: string };

test.beforeAll(() => {
  execFileSync(
    'bun',
    [
      'build',
      'e2e/support/live-intake-stage.tsx',
      '--target=browser',
      // 작업 공간 패키지(state-words 등)는 빌드한 dist가 아니라 원본을 묶는다 — 낡은 dist로 화면 글을 찍지 않게.
      '--conditions=bun',
      '--outdir',
      STAGE_DIR,
      '--define',
      'process.env.NODE_ENV="production"'
    ],
    { stdio: 'pipe' }
  );
  stage = {
    js: readFileSync(path.join(STAGE_DIR, 'live-intake-stage.js'), 'utf8'),
    css: readFileSync(path.join(STAGE_DIR, 'live-intake-stage.css'), 'utf8')
  };
});

/**
 * `panel`은 쪽 가운데서 시작하는 안쪽 스크롤 판(오늘 수집의 고정 판 꼴), `wide`는 가로로만 스크롤되는 표 감쌈(`overflow-x: auto`) 안에
 * 올린다.
 */
/**
 * 앱에서는 Tailwind `h-chip`·flex가 머리 두 줄의 높이를 고정해 건수 문장(`새 공고 2건 들어옴`)이 나타나도 목록이 밀리지 않는다. 무대는
 * Tailwind를 싣지 않으므로 같은 고정 높이를 여기 적는다 — 적지 않으면 문장이 생기며 머리가 32px 자라 목록이 밀리고, 느린 CI 기계에서만
 * 그 프레임이 잡혀 흔들림 0.023으로 떨어졌다(#1086). 부품 동작이 아니라 무대 배치의 차이다.
 */
const HEADER_ROWS =
  '[data-slot="intake-header"]>div{display:flex;align-items:center;justify-content:flex-end;gap:12px;height:28px}[data-slot="intake-header"] p{margin:0}';

async function openStage(page: Page, options: { readonly mount?: 'panel' | 'wide' } = {}) {
  await page.setViewportSize({ width: 1366, height: 768 });
  const mount =
    options.mount === 'panel'
      ? '<div style="height:200px"></div><div id="panel" style="height:400px;overflow:auto"><div id="root"></div></div>'
      : options.mount === 'wide'
        ? '<div style="overflow-x:auto"><div id="root"></div></div>'
        : '<div id="root"></div>';
  await page.setContent(
    `<!doctype html><html lang="ko"><head><style>body{margin:0;padding-bottom:100vh;font:14px sans-serif}${HEADER_ROWS}${stage.css}</style></head><body>${mount}</body></html>`
  );
  // 모듈로 싣는다. 보통 script로 실으면 묶음의 최상위 이름이 전역을 덮는다.
  await page.addScriptTag({ content: stage.js, type: 'module' });
  await page.waitForFunction(() => window.liveIntake !== undefined);
}

const schools = (page: Page) => page.locator('[data-kind="row"] a').allTextContents();

for (const cpu of [1, 6] as const)
  test(`새 줄이 맨 위에 끼어도 보던 줄은 transform으로만 옮겨 흔들림이 0이다(CPU ${cpu}배 느림)`, async ({
    page
  }) => {
    // CI 기계처럼 느리면 받은 줄이 대기열에 머문 렌더가 한 프레임 그려져 칩이 깜빡이고 쪽이 흔들렸다(#1086). 느린 CPU로도 잰다.
    if (cpu > 1) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    }
    await openStage(page);
    const result = await page.evaluate(async () => {
      type Shift = PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
        sources: {
          node: Node | null;
          previousRect: DOMRectReadOnly;
          currentRect: DOMRectReadOnly;
        }[];
      };
      let shift = 0;
      // 흔들린 요소를 함께 적어 두어, 실패하면 무엇이 밀렸는지 메시지가 말한다.
      const moved: string[] = [];
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Shift[]) {
          if (entry.hadRecentInput) continue;
          shift += entry.value;
          for (const source of entry.sources) {
            const node =
              source.node instanceof Element
                ? source.node.outerHTML.slice(0, 120)
                : String(source.node?.nodeName);
            moved.push(
              `${entry.value.toFixed(4)} ${node} y ${source.previousRect.y}→${source.currentRect.y} h ${source.previousRect.height}→${source.currentRect.height}`
            );
          }
        }
      });
      observer.observe({ type: 'layout-shift', buffered: false });
      const watched = document.querySelector<HTMLElement>('[data-key="105"]')!;
      const layoutTopBefore = watched.offsetTop;

      window.liveIntake!.publish('41', '42', '2026-12-14T01:40:30Z', [
        {
          id: '900',
          school: '새 학교 900',
          order: 1,
          area: '김해',
          arrivedAt: '2026-12-14T01:40:30Z'
        },
        {
          id: '901',
          school: '새 학교 901',
          order: 2,
          area: '김해',
          arrivedAt: '2026-12-14T01:40:30Z'
        }
      ]);
      await new Promise<void>((done) => {
        const wait = () =>
          document.querySelector('[data-key="901"]') ? done() : requestAnimationFrame(wait);
        wait();
      });
      // 자리 옮김(200ms)과 강조(2초)가 도는 동안의 이동까지 센다.
      await new Promise((done) => setTimeout(done, 600));
      observer.disconnect();

      // 음성 대조: 같은 높이의 보통 흐름 목록 맨 위에 줄을 끼우면 아래 줄이 밀려 흔들림이 생긴다 — 이 측정이 흔들림을 잡는다는 증거다.
      const control = document.createElement('ul');
      control.style.cssText =
        'position:fixed;top:0;left:0;width:300px;margin:0;padding:0;list-style:none';
      control.innerHTML = '<li style="height:40px">가</li>'.repeat(10);
      document.body.append(control);
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      let controlShift = 0;
      const controlObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Shift[]) controlShift += entry.value;
      });
      controlObserver.observe({ type: 'layout-shift', buffered: false });
      control.insertAdjacentHTML('afterbegin', '<li style="height:40px">새 줄</li>');
      await new Promise((done) => setTimeout(done, 300));
      controlObserver.disconnect();
      control.remove();

      return { shift, moved, controlShift, layoutTopAfter: watched.offsetTop, layoutTopBefore };
    });

    expect(await schools(page).then((names) => names.slice(0, 3))).toEqual([
      '새 학교 900',
      '새 학교 901',
      '김해 학교 1'
    ]);
    expect(result.shift, result.moved.join('\n')).toBe(0);
    // 보던 줄의 레이아웃 자리는 그대로이고 눈에 보이는 자리만 transform으로 옮겼다.
    expect(result.layoutTopAfter).toBe(result.layoutTopBefore);
    expect(result.controlShift).toBeGreaterThan(0);
    if (cpu === 1)
      await page.screenshot({ path: 'test-results/foundation/live-intake-arrived-1366.png' });
  });

test('목록을 내려 읽는 중이면 새 줄은 `새 공고 N건 · 맨 위로` 뒤에서 기다리고, 누르면 끼우며 초점이 그 줄로 간다', async ({
  page
}) => {
  await openStage(page);
  // 목록 머리가 화면 위로 사라질 만큼 내린다.
  await page.mouse.wheel(0, 200);
  await page.waitForFunction(() => window.scrollY >= 100);
  await page.evaluate(() =>
    window.liveIntake!.publish('41', '42', '2026-12-14T01:40:30Z', [
      {
        id: '900',
        school: '새 학교 900',
        order: 1,
        area: '김해',
        arrivedAt: '2026-12-14T01:40:30Z'
      }
    ])
  );
  const chip = page.getByRole('button', { name: '새 공고 1건 · 맨 위로' });
  await expect(chip).toBeAttached();
  expect((await schools(page))[0]).toBe('김해 학교 1');

  // 쪽을 움직이지 않고 누른다. 무대 머리는 위에 붙지 않아 칩이 화면 밖이고, `click()`은 누르기 전에 쪽을 올리는데 그러면 목록 머리가
  // 보여 읽는 중이 풀리고 기다리던 줄이 먼저 끼며 칩이 사라진다(#1086 — 쪽을 올리면 끼우는 것은 의도된 동작이다). 화면에서는 칩이
  // 머리에 붙어 보이는 채로 눌린다.
  await chip.dispatchEvent('click');
  await expect(page.getByRole('link', { name: '새 학교 900' })).toBeFocused();
  expect((await schools(page))[0]).toBe('새 학교 900');
});

test('가로로만 스크롤되는 표 감쌈 안이어도 문서를 내리면 읽는 중으로 보고 새 줄을 붙든다', async ({
  page
}) => {
  await openStage(page, { mount: 'wide' });
  // 목록 머리가 화면 위로 사라질 만큼 내린다.
  await page.mouse.wheel(0, 200);
  await page.waitForFunction(() => window.scrollY >= 100);
  await page.evaluate(() =>
    window.liveIntake!.publish('41', '42', '2026-12-14T01:40:30Z', [
      {
        id: '900',
        school: '새 학교 900',
        order: 1,
        area: '김해',
        arrivedAt: '2026-12-14T01:40:30Z'
      }
    ])
  );
  const chip = page.getByRole('button', { name: '새 공고 1건 · 맨 위로' });
  await expect(chip).toBeAttached();
  expect((await schools(page))[0]).toBe('김해 학교 1');
});

test('쪽 가운데서 시작하는 안쪽 스크롤 판을 내려도 읽는 중으로 보고 새 줄을 붙든다', async ({
  page
}) => {
  await openStage(page, { mount: 'panel' });
  // 판 안 표식은 판 위로 사라지지만 화면(viewport) 기준으로는 아직 위에서 80px 아래다 — 화면 기준 판정이면 여기서 읽는 중을 놓친다.
  await page.evaluate(async () => {
    document.getElementById('panel')!.scrollTop = 120;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  await page.evaluate(() =>
    window.liveIntake!.publish('41', '42', '2026-12-14T01:40:30Z', [
      {
        id: '900',
        school: '새 학교 900',
        order: 1,
        area: '김해',
        arrivedAt: '2026-12-14T01:40:30Z'
      }
    ])
  );
  await expect(page.getByRole('button', { name: '새 공고 1건 · 맨 위로' })).toBeAttached();
  expect((await schools(page))[0]).toBe('김해 학교 1');
});

test('멈춘 동안 받은 줄은 기다리고 줄에 둔 초점은 그대로다 — 다시 켜면 끼우고 초점이 새 줄로 간다', async ({
  page
}) => {
  await openStage(page);
  const pause = page.getByRole('button', { name: '자동 반영 멈춤' });
  await pause.click();
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  const reading = page.getByRole('link', { name: '김해 학교 3' });
  await reading.focus();

  await page.evaluate(() =>
    window.liveIntake!.publish('41', '42', '2026-12-14T01:40:30Z', [
      {
        id: '900',
        school: '새 학교 900',
        order: 1,
        area: '김해',
        arrivedAt: '2026-12-14T01:40:30Z'
      }
    ])
  );
  await expect(page.getByRole('button', { name: '새 공고 1건 · 맨 위로' })).toBeVisible();
  await expect(reading).toBeFocused();
  await expect(page.getByRole('status')).toHaveText('새 공고 1건 들어옴');

  await pause.click();
  await expect(page.getByRole('link', { name: '새 학교 900' })).toBeFocused();
  await expect(pause).toHaveAttribute('aria-pressed', 'false');
});

test('바뀐 줄이 너무 많으면 목록을 갈아엎지 않고 `새 공고 불러오기` 배너를 띄워 누를 때만 다시 읽는다', async ({
  page
}) => {
  await openStage(page);
  const before = await schools(page);
  await page.evaluate(() => window.liveIntake!.tooMany('41', '45', '2026-12-14T01:41:00Z'));
  const banner = page.getByRole('button', { name: '새 공고 불러오기' });
  await expect(banner).toBeVisible();
  expect(await schools(page)).toEqual(before);
  expect(await page.evaluate(() => window.liveIntake!.reloads())).toBe(0);
  await banner.click();
  expect(await page.evaluate(() => window.liveIntake!.reloads())).toBe(1);
  await page.screenshot({ path: 'test-results/foundation/live-intake-reload-1366.png' });
});
