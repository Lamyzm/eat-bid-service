import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { launchExtension, openPanelFor, shootSideBySide, type ExtensionBrowser } from './extension';

// 크롬 웹 스토어 등록 스크린샷이다(#319, STORE.md 1부). 스토어 규격 1280×800 꽉 채운 한 장에 연습 화면(가짜 eaT)과 오른쪽
// 사이드 패널을 나란히 찍는다. 스토어에 공개되는 그림이라 업체 이름은 연습 화면의 가짜 이름을 쓰고 진짜 eaT는 열지 않는다.
// 올릴 때만 `EATBID_STORE_SHOTS_DIR`에 저장 폴더를 주고 돌린다 — 평소 e2e에서는 건너뛴다.
const SHOTS_DIRECTORY = process.env.EATBID_STORE_SHOTS_DIR;
const WINDOW = { width: 1280, height: 800 } as const;
const PANEL_WIDTH = 400;
// 가짜 Server의 등록 사업장 하나와 사업자번호만 맞춘다. 패널은 eaT 화면이 보인 업체 이름을 쓰므로 가짜 이름이 찍힌다.
const PRACTICE = { firm: '연습 업체', brno: '900-00-00016', bidNo: 'E261204-702470-0' };

test.describe.configure({ mode: 'serial' });
test.skip(SHOTS_DIRECTORY === undefined, '스토어 그림을 만들 때만 EATBID_STORE_SHOTS_DIR로 켠다');

let browser: ExtensionBrowser;
let fakeEatOrigin: string;

test.beforeAll(async ({}, testInfo) => {
  fakeEatOrigin = String(testInfo.config.metadata.fakeEatOrigin);
  const siteOrigin = String(testInfo.config.metadata.siteOrigin);
  browser = await launchExtension();
  const page = await browser.context.newPage();
  await page.request.get(`${siteOrigin}/__reset`);
  await page.goto(`${siteOrigin}/login`);
  await page.close();
  mkdirSync(SHOTS_DIRECTORY ?? '', { recursive: true });
});

test.afterAll(async () => {
  await browser?.context.close();
});

test.afterEach(() => {
  expect(browser.outsideRequests).toEqual([]);
});

async function openPractice(): Promise<Page> {
  const page = await browser.context.newPage();
  await page.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams(PRACTICE).toString()}`);
  return page;
}

const fileFor = (name: string) => path.join(SHOTS_DIRECTORY ?? '', `${name}.png`);

test('스토어 1: 공고 상세 옆에 eatbid 값이 뜬다', async () => {
  const eat = await openPractice();
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-firm')).toHaveText(PRACTICE.firm);
  await expect(panel.getByTestId('panel-fill')).toBeEnabled();
  await shootSideBySide(browser, eat, panel, WINDOW, PANEL_WIDTH, fileFor('store-01-value'));
  await panel.close();
  await eat.close();
});

test('스토어 2: 금액 칸에 넣고 같게 들어갔는지 보여 준다', async () => {
  const eat = await openPractice();
  const panel = await openPanelFor(browser, eat);
  await panel.getByTestId('panel-fill').click();
  await expect(panel.getByTestId('panel-fill-tag')).toHaveText('eatbid 값과 같게 넣음');
  await shootSideBySide(browser, eat, panel, WINDOW, PANEL_WIDTH, fileFor('store-02-filled'));
  await panel.close();
  await eat.close();
});
