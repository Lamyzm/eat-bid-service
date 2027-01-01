import { readFileSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import { launchExtension, openPanelFor, type ExtensionBrowser } from './extension';

// 새 업체 한 바퀴(#530)의 마지막 칸이다. web 화면이 이용권과 자리를 받은 뒤 보인 값을, 같은 업체가 가짜 eaT 상세 화면을 열었을 때 확장 패널이
// 같은 값으로 보이는지 본다. 확장은 가짜 Server가 아니라 harness가 띄운 진짜 Nest(시험 DB)에 붙어 있다. 진짜 eaT로는 시험하지 않는다.

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} 환경 값이 필요합니다. apps/web의 test:e2e:auth로 돌린다.`);
  return value;
}

type FirmKey = 'many' | 'few' | 'none';
interface Journey {
  readonly firms: Record<FirmKey, string>;
  readonly auctions: Record<'floor90' | 'floor90NoBase', { readonly bidNo: string }>;
}
const journey = JSON.parse(requiredEnvironment('EATBID_E2E_JOURNEY')) as Journey;
const shown = JSON.parse(readFileSync(requiredEnvironment('EATBID_E2E_JOURNEY_VALUES_FILE'), 'utf8')) as Record<FirmKey, string>;
const COOKIES: Record<FirmKey, string> = {
  many: 'EATBID_E2E_SESSION_COOKIE_MANY',
  few: 'EATBID_E2E_SESSION_COOKIE_FEW',
  none: 'EATBID_E2E_SESSION_COOKIE_NONE',
};

let browser: ExtensionBrowser;
let fakeEatOrigin: string;

test.beforeAll(async ({}, testInfo) => {
  fakeEatOrigin = String(testInfo.config.metadata.fakeEatOrigin);
  browser = await launchExtension();
});

test.afterAll(async () => {
  await browser?.context.close();
});

test.afterEach(() => {
  expect(browser.outsideRequests).toEqual([]);
});

/** 사이트에 그 사장님으로 로그인한 상태다. 확장은 사이트 세션 쿠키를 그대로 쓴다(ADR 0032 §1). */
async function signInAs(firm: FirmKey): Promise<void> {
  const cookie = requiredEnvironment(COOKIES[firm]);
  const separator = cookie.indexOf('=');
  await browser.context.clearCookies();
  await browser.context.addCookies([
    { name: cookie.slice(0, separator), value: cookie.slice(separator + 1), domain: '127.0.0.1', path: '/', httpOnly: true, secure: false, sameSite: 'Lax' },
  ]);
}

async function panelFor(firm: FirmKey, bidNo: string): Promise<{ eat: Page; panel: Page }> {
  await signInAs(firm);
  const number = journey.firms[firm];
  const query = new URLSearchParams({ firm: '시험상회', brno: `${number.slice(0, 3)}-${number.slice(3, 5)}-${number.slice(5)}`, bidNo });
  const eat = await browser.context.newPage();
  await eat.goto(`${fakeEatOrigin}/eat/detail?${query.toString()}`);
  return { eat, panel: await openPanelFor(browser, eat) };
}

/**
 * 같은 수인지 본다. web은 소수 셋째 자리를 채워 `90.270%`로, 패널은 끝의 0을 떼어 `90.27%`로 적는다 — 표기 차이는 이 시험이 묻는
 * 이음새(같은 공고에 같은 값이 닿는가)가 아니라서 끝의 0을 떼고 견준다.
 */
function sameNumber(percent: string): RegExp {
  const digits = percent.replace(/%$/u, '').replace(/\.?0+$/u, '');
  return new RegExp(`^${digits.replace('.', '\\.')}0*%$`, 'u');
}

async function expectSameValue(firm: FirmKey): Promise<void> {
  const { eat, panel } = await panelFor(firm, journey.auctions.floor90.bidNo);
  try {
    await expect(panel.getByTestId('panel-percent')).toHaveText(sameNumber(shown[firm]));
  } finally {
    await Promise.all([panel.close(), eat.close()]);
  }
}

test('기록 많은 업체는 넣을 공고 화면과 같은 자기 K2 값을 확장에서 본다', async () => {
  await expectSameValue('many');
});

test('기록 많은 업체도 기초금액 없는 공고는 확장에서 계산 전이다', async () => {
  const { eat, panel } = await panelFor('many', journey.auctions.floor90NoBase.bidNo);
  await expect(panel.getByTestId('panel-message')).toHaveText('계산 전');
  await expect(panel.getByTestId('panel-percent')).toHaveCount(0);
  await Promise.all([panel.close(), eat.close()]);
});

test('기록 적은 업체는 넣을 공고 화면에서 받은 번호와 같은 값을 확장에서 본다', async () => {
  // K2가 없는 업체는 그 공고의 목록에서 다음 값을 받는다(ADR 0156 결정 2). 한 번 받은 번호라 어느 화면에서 물어도 같다.
  await expectSameValue('few');
});

test('기록 없는 업체는 운영자가 지역을 정한 뒤 넣을 공고 화면과 같은 값을 확장에서 본다', async () => {
  // 원본 업체에 아직 이어지지 않은 번호도 업체 연결 여부로 닫지 않고 같은 판정을 받는다(#533 ④).
  await expectSameValue('none');
});
