import { expect, test } from '@playwright/test';

import { launchExtension, updateExtension } from './extension';

/**
 * 처음 설치했을 때만 안내 탭이 열린다(#1629, ADR 0096 결정 4). 크롬을 다시 켠 때는 여기서 보지 않는다. 명령줄로 실은 확장은 시험용 크롬이 켤 때마다 새로
 * 설치한 것으로 알린다.
 */
test('처음 설치하면 안내 탭이 하나 열리고 확장이 갱신되면 열리지 않는다', async ({}, testInfo) => {
  const siteOrigin = String(testInfo.config.metadata.siteOrigin);
  const browser = await launchExtension();
  expect(browser.installTabs).toEqual([`${siteOrigin}/help#open-panel`]);
  await updateExtension(browser);
  await browser.context.pages()[0]?.waitForTimeout(1000);
  expect(browser.context.pages().map((page) => page.url()).filter((url) => url.startsWith(siteOrigin))).toEqual([]);
  expect(browser.outsideRequests).toEqual([]);
  await browser.context.close();
});
