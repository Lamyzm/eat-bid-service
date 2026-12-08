import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { launchExtension, openPanelFor, shootSideBySide, type ExtensionBrowser } from './extension';

// 크롬 웹 스토어 등록 스크린샷이다(#319, STORE.md 1부). 스토어 규격 1280×800 꽉 채운 한 장에 왼쪽 공고 상세 자리표시와 오른쪽
// 사이드 패널을 나란히 찍는다. 확장은 연습 화면(가짜 eaT)에서 그대로 돌고, 왼쪽 그림만 자리표시로 바꾼다(placeholderOf). 스토어에 공개되는 그림이라 업체 이름은 연습 화면의 가짜 이름을 쓰고 진짜 eaT는 열지 않는다.
// 올릴 때만 `EATBID_STORE_SHOTS_DIR`에 저장 폴더를 주고 돌린다 — 평소 e2e에서는 건너뛴다.
const SHOTS_DIRECTORY = process.env.EATBID_STORE_SHOTS_DIR;
const WINDOW = { width: 1280, height: 800 } as const;
const PANEL_WIDTH = 400;
// 가짜 Server의 등록 사업장 하나와 사업자번호만 맞춘다. 패널은 eaT 화면이 보인 업체 이름을 쓰므로 가짜 이름이 찍힌다.
// 기초금액은 가짜 Server가 값을 계산한 기준(3,960,000원)과 같아야 확장이 두 기초금액을 같다고 본다.
const PRACTICE = { firm: '연습 업체', brno: '900-00-00016', bidNo: 'E261204-702470-0', base: '3960000' };
const PRACTICE_BASE_TEXT = '3,960,000원';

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

const skeleton = (width: number) => `<span style="display:block;height:12px;width:${width}px;border-radius:6px;background:#e5e8eb"></span>`;
const row = (label: string, value: string) =>
  `<div style="display:flex;align-items:center;gap:24px;padding:16px 0;border-bottom:1px solid #f2f4f6">`
  + `<span style="width:120px;color:#66717d;font-size:15px">${label}</span>${value}</div>`;

/**
 * 스크린샷 왼쪽에 놓는 자리표시 화면이다. 연습 화면은 시험용이라 꾸밈 없는 폼과 입찰 단추 자리가 있어, 스토어 그림에서는 자동 투찰처럼
 * 읽히거나 미완성으로 보인다(정언명령 8). 그래서 확장이 실제로 읽고 넣은 연습 화면의 공고번호·입찰금액 칸 값만 옮겨, eaT 로고·상표 없이
 * 회색 공고 상세 꼴로 다시 그린다. 연습 화면 자체와 e2e 동작은 그대로다.
 */
async function placeholderOf(practice: Page): Promise<Page> {
  const bidNo = await practice.getByTestId('fake-bid-number').inputValue();
  const amount = await practice.getByTestId('fake-amount').inputValue();
  const amountText = amount === '' || amount === '0' ? '' : `${amount}원`;
  const page = await browser.context.newPage();
  await page.setContent(
    `<body style="margin:0;background:#f9fafb;font-family:'Pretendard','Malgun Gothic',sans-serif;color:#191f28">`
    + `<div style="margin:32px;padding:28px 32px;background:#fff;border:1px solid #e5e8eb;border-radius:16px">`
    + `<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">`
    + `<span style="font-size:20px;font-weight:700">공고 상세</span><span style="font-size:13px;color:#66717d">예시 화면</span></div>`
    + row('공고번호', `<span style="font-size:16px">${bidNo}</span>`)
    + row('기관', skeleton(220))
    + row('마감', skeleton(160))
    + row('기초금액', `<span style="font-size:16px">${PRACTICE_BASE_TEXT}</span>`)
    + row('입찰금액', `<span style="display:inline-block;min-width:200px;padding:10px 14px;border:1px solid #d1d6db;border-radius:8px;font-size:16px;text-align:right;min-height:20px">${amountText}</span>`)
    + `<div style="display:grid;gap:10px;padding-top:20px">${skeleton(520)}${skeleton(460)}${skeleton(380)}</div>`
    + `</div></body>`,
  );
  return page;
}

async function shoot(practice: Page, panel: Page, name: string): Promise<void> {
  const placeholder = await placeholderOf(practice);
  await shootSideBySide(browser, placeholder, panel, WINDOW, PANEL_WIDTH, fileFor(name));
  await placeholder.close();
}

test('스토어 1: 공고 상세 옆에 eatbid 값이 뜬다', async () => {
  const eat = await openPractice();
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-firm')).toHaveText(PRACTICE.firm);
  await expect(panel.getByTestId('panel-fill')).toBeEnabled();
  await shoot(eat, panel, 'store-01-value');
  await panel.close();
  await eat.close();
});

test('스토어 2: 금액 칸에 넣고 같게 들어갔는지 보여 준다', async () => {
  const eat = await openPractice();
  const panel = await openPanelFor(browser, eat);
  await panel.getByTestId('panel-fill').click();
  await expect(panel.getByTestId('panel-fill-tag')).toHaveText('eatbid 값과 같게 넣음');
  await shoot(eat, panel, 'store-02-filled');
  await panel.close();
  await eat.close();
});
