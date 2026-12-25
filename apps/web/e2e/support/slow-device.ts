/** @module 책임: 이 PC보다 느린 기기를 흉내 낸다. 화면이 다 붙기 전에 사람이 먼저 누르는 때는 느린 기기에서만 생긴다. */
import type { Page } from '@playwright/test';

/** 보급형 휴대폰만큼(6배) 늦춘다. 화면을 열기 전에 부른다. */
export async function slowDevice(page: Page, rate = 6): Promise<void> {
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate });
}
