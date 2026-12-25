/**
 * @module 책임: 업체 화면 플래그를 켜지 않은 web(운영 기본, #1005)에서 업체 찾기·업체 상세 주소가 없는 화면이고, 머리 찾기 판이 업체를 찾지
 * 않아 업체 화면으로 가는 링크가 하나도 없는지 검사한다. 프로덕션 build 스위트(playwright.cache.config.ts)에서 돈다.
 */
import { searchV1Operations } from '@eatbid/contracts/api/v1/search';
import { expect, test, type Page } from '@playwright/test';

import { FIXTURE_FIRM_ID } from './support/firm-fixture';
import { FIXTURE_SCHOOL_ID } from './support/organization-ledger-fixture';

async function prepare(page: Page) {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
  await page.setViewportSize({ width: 1366, height: 900 });
}

test('플래그가 꺼지면 업체 찾기와 업체 상세 주소는 없는 화면이다', async ({ page }) => {
  await prepare(page);
  await page.goto('/firms?q=%EA%B0%80%EB%9E%8C');
  await expect(page.locator('[data-slot="firms-not-found"]')).toBeVisible();
  await page.goto(`/firms/${FIXTURE_FIRM_ID}`);
  await expect(page.locator('[data-slot="firms-not-found"]')).toBeVisible();
});

test('플래그가 꺼지면 머리 찾기 판에 업체 묶음이 없고 업체 화면으로 가는 링크도 없다', async ({
  page
}) => {
  await prepare(page);
  // 프로덕션 build는 `/api/**`를 Nest ingress에 맡겨 rewrite가 없다. 브라우저의 머리 찾기 요청을 여기서 받아 무엇을 청했는지 잰다.
  const asked: string[] = [];
  await page.route(
    (url) => url.pathname === searchV1Operations.search.openApiPath,
    (route) => {
      asked.push(route.request().url());
      return route.fulfill({
        json: { areas: [], organizations: [], auctions: [], meta: { asOf: '2026-12-16T09:00:00Z' } }
      });
    }
  );
  await page.goto(`/organizations/${FIXTURE_SCHOOL_ID}`);
  // 기본 세션은 연결 사업장이 없어 학교 이름 대신 `학교` 제목이 선다. 판을 열 셸만 서면 된다.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: '학교·지역·공고번호 찾기' }).click();
  const panel = page.getByRole('dialog', { name: '찾기' });
  await expect(panel.getByRole('option', { name: '도움말' })).toBeVisible();
  await expect(panel.getByRole('option', { name: '업체 찾기' })).toHaveCount(0);
  await panel.getByRole('combobox', { name: '학교·지역·공고번호 찾기' }).fill('가람');
  await expect(panel.getByRole('heading', { name: '‘가람’ 검색 결과가 없어요' })).toBeVisible();
  await expect(panel.getByRole('option', { name: /업체 .*모두 보기/ })).toHaveCount(0);
  expect(asked.length).toBeGreaterThan(0);
  expect(asked.every((url) => !url.includes('include=firms'))).toBe(true);
  await expect(page.locator('a[href^="/firms"]')).toHaveCount(0);
});
