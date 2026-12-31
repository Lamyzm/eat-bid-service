import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { launchExtension, openPanelFor, shootSideBySide, type ExtensionBrowser } from './extension';
import { CONFIRMED_STATES, UNDRAWN_STATES } from './panel-states.mjs';

// 확정 시안(PDR-0047)과 나란히 놓고 보는 화면 모음이다. 시안의 상태와 시안에 없는 상태를 같은 이름으로 찍는다. 상태마다 패널을 폭 360·480px,
// 높이 593·905px(시안을 그린 두 창에서 크롬이 그리는 패널 머리 40px를 뺀 높이)로 찍고, 화면보다 길면 전체 길이로 한 장 더 남긴다. 1366×768, 1920×1080, 2560×1440 창에 eaT 화면과 붙인 사진도 저장한다.
// 대조할 때만 `EATBID_PANEL_SHOTS_DIR`에 저장 폴더를 주고 돌린다 — 평소 e2e에서는 건너뛴다. 가짜 eaT·가짜 Server만 쓴다.
const SHOTS_DIRECTORY = process.env.EATBID_PANEL_SHOTS_DIR;
const WINDOW = { width: 1366, height: 768 } as const;
const WIDE_WINDOWS = [{ width: 1920, height: 1080 }, { width: 2560, height: 1440 }] as const;
const PANEL_WIDTH = 360;
const PANEL_WIDTHS = [PANEL_WIDTH, 480] as const;
const PANEL_HEIGHTS = [593, 905] as const;

test.describe.configure({ mode: 'serial' });
test.skip(SHOTS_DIRECTORY === undefined, '시안 대조 때만 EATBID_PANEL_SHOTS_DIR로 켠다');

let browser: ExtensionBrowser;
let fakeEatOrigin: string;
let siteOrigin: string;

test.beforeAll(async ({}, testInfo) => {
  fakeEatOrigin = String(testInfo.config.metadata.fakeEatOrigin);
  siteOrigin = String(testInfo.config.metadata.siteOrigin);
  browser = await launchExtension();
  const page = await browser.context.newPage();
  await page.request.get(`${siteOrigin}/__reset`);
  await page.goto(`${siteOrigin}/login`);
  await page.close();
});

test.afterAll(async () => {
  await browser?.context.close();
});

test.afterEach(() => {
  expect(browser.outsideRequests).toEqual([]);
});

async function openEat(query: Record<string, string>): Promise<Page> {
  const page = await browser.context.newPage();
  await page.setViewportSize({ width: WINDOW.width - PANEL_WIDTH, height: WINDOW.height });
  await page.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams(query).toString()}`);
  return page;
}

/** 들어오는 움직임이 끝나기를 기다린다. 끝이 없는 움직임(불러오는 중)은 기다리지 않는다. */
async function motionDone(panel: Page): Promise<void> {
  await panel.evaluate(async () => {
    const running = document.getAnimations().filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.allSettled(running.map(async (animation) => animation.finished));
  });
}

/** 붙인 사진을 만들며 다른 탭을 여닫으면 패널이 다시 보인 것으로 알고 값을 새로 묻는다. 그 답이 자리 잡을 시간이다. */
const REFRESH_SETTLES_MS = 800;

/** 한 상태를 폭·높이마다 찍는다. 긴 화면은 스크롤 아래까지 한 장 더 남긴다. */
async function shoot(name: string, eat: Page, panel: Page): Promise<void> {
  const directory = SHOTS_DIRECTORY ?? '';
  mkdirSync(directory, { recursive: true });
  await panel.evaluate(() => document.fonts.ready);
  for (const width of PANEL_WIDTHS) {
    for (const height of PANEL_HEIGHTS) {
      await panel.setViewportSize({ width, height });
      await motionDone(panel);
      await panel.screenshot({ path: path.join(directory, `${name}-${width}x${height}.png`) });
    }
    await panel.screenshot({ path: path.join(directory, `${name}-${width}-full.png`), fullPage: true });
  }
  // 패널 폭은 창 폭과 상관없다. 창이 커지면 패널의 세로만 길어지므로 넓은 창에서도 한 장씩 남긴다.
  for (const window of [WINDOW, ...WIDE_WINDOWS]) {
    await panel.waitForTimeout(REFRESH_SETTLES_MS);
    await motionDone(panel);
    await shootSideBySide(browser, eat, panel, window, PANEL_WIDTH, path.join(directory, `${name}-window-${window.width}.png`));
  }
}

type Act = (panel: Page, eat: Page) => Promise<void>;

async function fill(panel: Page): Promise<void> {
  await panel.getByTestId('panel-fill').click();
  await expect(panel.getByTestId('panel-compare')).toHaveAttribute('data-result', 'filled');
}

/** 화면을 연 뒤 손이 더 가는 상태의 할 일이다. */
const ACTS: Readonly<Record<string, Act>> = {
  '02-ten-firms': async (panel) => panel.getByTestId('panel-open-firms').click(),
  '03-ten-past': async (panel) => panel.getByTestId('panel-open-past').click(),
  '04-ten-year': async (panel) => panel.getByTestId('panel-open-year').click(),
  '06-fourteen-firms': async (panel) => panel.getByTestId('panel-open-firms').click(),
  '53-year-two-digits': async (panel) => panel.getByTestId('panel-open-year').click(),
  '09-put': fill,
  '10-off': async (panel, eat) => {
    await fill(panel);
    await eat.getByTestId('fake-amount').fill('513000');
    await eat.getByTestId('fake-amount').press('End');
    await eat.getByTestId('fake-amount').press('0');
    await expect(panel.getByTestId('panel-compare')).toHaveAttribute('data-result', 'differs');
  },
  '50-update-not-received': async (panel) => {
    // 압축 풀어 깐 시험 확장은 스토어 주소가 없어 새 버전을 받지 못한다. 누른 뒤의 안내 줄 화면이다.
    await panel.getByTestId('panel-update').click();
    await expect(panel.getByTestId('panel-update-note')).toBeVisible();
    await expect(panel.getByTestId('panel-update')).toBeEnabled();
  },
  '51-fill-and-copy-failed': async (panel) => {
    await panel.evaluate(() => {
      const send = chrome.tabs.sendMessage.bind(chrome.tabs) as (tabId: number, message: unknown) => Promise<unknown>;
      const refuse = async (tabId: number, message: { type?: string }) =>
        message.type === 'eatbid:fill-eat-amount' ? { outcome: 'refused', reason: 'page' } : send(tabId, message);
      Object.defineProperty(chrome.tabs, 'sendMessage', { value: refuse, configurable: true });
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('권한 없음'); } }, configurable: true });
    });
    await panel.getByTestId('panel-fill').click();
    await expect(panel.getByTestId('panel-compare')).toHaveAttribute('data-result', 'failed');
    await panel.getByTestId('panel-copy').click();
    await expect(panel.getByTestId('panel-copy')).toHaveText('복사 실패');
  },
};

for (const shot of [...CONFIRMED_STATES, ...UNDRAWN_STATES]) {
  test(`${shot.name} 화면을 폭과 높이마다 찍는다`, async () => {
    const control = await browser.context.newPage();
    for (const route of shot.control ?? []) await control.request.get(`${siteOrigin}${route}`);
    const eat = await openEat(shot.eat);
    const panel = await openPanelFor(browser, eat);
    const ready = panel.getByTestId(shot.ready).first();
    await expect(ready).toBeVisible();
    if (shot.text !== undefined) await expect(ready).toHaveText(shot.text);
    await ACTS[shot.name]?.(panel, eat);
    await shoot(shot.name, eat, panel);
    await control.request.get(`${siteOrigin}/__reset`);
    await control.request.get(`${siteOrigin}/login`);
    await panel.close();
    await eat.close();
    await control.close();
  });
}

test('52 eaT가 아닌 화면을 찍는다', async () => {
  const other = await browser.context.newPage();
  await other.setContent('<body style="font:17px sans-serif;padding:24px">다른 사이트</body>');
  const panel = await openPanelFor(browser, other);
  await expect(panel.getByTestId('panel-message')).toHaveText('eaT 공고 상세를 열어 주세요');
  await shoot('52-not-eat-page', other, panel);
  await panel.close();
  await other.close();
});
