/** 사업장끼리 값을 나누는 계정으로 학교 화면을 여는 시험 손잡이다. 열지 않은 공고의 `값 보기`는 학교 화면에만 있다(ADR 0148 결정 8). */
import { type Page, type TestInfo } from '@playwright/test';

import { FIXTURE_SCHOOL_ID } from './organization-ledger-fixture';
import { OWNER_SESSION_COOKIE_PREFIX, SESSION_COOKIE_NAME } from './session-fixture';

/** 연 공고를 fixture 서버가 쿠키마다 기억한다. 다시 돌린 시험이 앞 시험의 공고를 보지 않게 한다. */
export const splitAccount = (info: TestInfo) =>
  `3-split-${info.testId}x${info.retry}x${Date.now()}`;

export const openRows = (page: Page) => page.locator('#main-content [data-slot="school-open-row"]');

export async function openSchool(page: Page, account: string): Promise<void> {
  await page.context().addCookies([
    {
      name: SESSION_COOKIE_NAME,
      value: `${OWNER_SESSION_COOKIE_PREFIX}${account}`,
      domain: '127.0.0.1',
      path: '/'
    }
  ]);
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
  await page.goto(`/organizations/${FIXTURE_SCHOOL_ID}`);
}
