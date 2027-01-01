import { expect, test } from '@playwright/test';

import { launchExtension, updateExtension } from './extension';

/** 처음 설치했을 때만 안내 탭이 열린다(#1629, ADR 0096 결정 4). 설치를 기억하는 프로필 하나로 크롬을 두 번 켠다. */
test('처음 설치하면 안내 탭이 하나 열리고 확장 갱신과 크롬 다시 켜기에서는 열리지 않는다', async ({}, testInfo) => {
  const siteOrigin = String(testInfo.config.metadata.siteOrigin);
  const profile = testInfo.outputPath('profile');
  const first = await launchExtension({ profile });
  const guidePages = (context: typeof first.context) => context.pages().filter((page) => page.url().startsWith(siteOrigin)).map((page) => page.url());
  expect(first.installTabs).toEqual([`${siteOrigin}/help#open-panel`]);
  await updateExtension(first);
  await first.context.pages()[0]?.waitForTimeout(1000);
  expect(guidePages(first.context)).toEqual([]);
  await first.context.close();

  const second = await launchExtension({ profile, installed: true });
  await second.context.pages()[0]?.waitForTimeout(1000);
  expect(guidePages(second.context)).toEqual([]);
  await second.context.close();
});
