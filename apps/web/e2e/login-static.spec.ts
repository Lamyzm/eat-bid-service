/**
 * @module 책임: 배포판의 로그인 화면이 자바스크립트를 받기 전, 첫 HTML만으로 로그인 칸과 첫 그림을 제자리에 세우는지 검사한다(#1428). dev는 요청마다 화면을 다시 만들어 첫 HTML이 배포판과 다르다.
 */
import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] }, javaScriptEnabled: false });

test('첫 HTML만으로 로그인 칸과 단추, 첫 그림이 제자리에 선다', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1, name: '로그인 · 가입' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Google로 로그인' })).toBeVisible();
  await expect(
    page.locator('#main-content').getByText('처음이어도 Google 계정으로 바로 가입돼요.')
  ).toBeVisible();
  await expect(page.locator('.login-window svg')).toBeVisible();
});
