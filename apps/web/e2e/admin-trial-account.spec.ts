/**
 * @module 책임: 고객 목록 아래의 `체험 계정` 링크로 그 계정의 화면을 열고 사업자번호를 넣는 길을 브라우저에서 검사한다(ADR 0159 결정 7). 글이 바뀌는 동안 아래 사업장
 * 칸이 밀리지 않는지, 좁은 창에서 가로로 넘치지 않는지, 고객 계정의 화면에는 번호 칸이 없는지도 본다. 쓰기 요청은 브라우저에서 가로챈다.
 */
import { operatorTrialAccountV1Operations } from '@eatbid/contracts/api/v1/operator';
import { expect, test } from '@playwright/test';

import { CUSTOMER_WORKSPACE_ID } from './support/operator-customer-fixture';
import { SEATS_SESSION_COOKIE_VALUE } from './support/operator-seats-fixture';
import { TRIAL_SESSION_COOKIE_VALUE } from './support/operator-trial-account-fixture';
import { signedInStorageState } from './support/session-fixture';

const ADD_PATH = operatorTrialAccountV1Operations.addOperatorTrialBusiness.openApiPath.replace(
  '{workspaceId}',
  CUSTOMER_WORKSPACE_ID
);

test.describe('체험 계정이 있는 운영자', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', TRIAL_SESSION_COOKIE_VALUE) });

  test('고객 목록 아래 링크로 열어 사업자번호를 이어서 넣고, 아래 사업장 칸은 밀리지 않는다', async ({
    page
  }) => {
    const sent: unknown[] = [];
    await page.route(
      (url) => url.pathname === ADD_PATH,
      (route) => {
        sent.push(route.request().postDataJSON());
        return route.fulfill({ json: { kind: sent.length === 1 ? 'added' : 'already-added' } });
      }
    );
    for (const width of [390, 1366]) {
      sent.length = 0;
      await page.setViewportSize({ width, height: 768 });
      await page.goto('/admin/customers');
      await page.getByRole('link', { name: '체험 계정', exact: true }).click();
      await expect(page.getByText(`체험 계정 · 고객 번호 ${CUSTOMER_WORKSPACE_ID}`)).toBeVisible({
        timeout: 30_000
      });

      const form = page.getByRole('form', { name: '사업장 추가' });
      const field = form.getByRole('textbox', { name: '사업자등록번호' });
      const tiles = page.getByRole('group', { name: '사업장', exact: true });
      const top = async () => (await tiles.boundingBox())?.y;
      await field.fill('9000010023');
      const before = await top();
      await field.fill('90000');
      await field.press('Enter');
      await expect(field).toHaveAccessibleDescription('숫자 10자리를 모두 적어 주세요');
      expect(await top(), `폭 ${width}에서 칸의 오류 글이 아래를 밀었다`).toBe(before);

      await field.fill('9000010023');
      await field.press('Enter');
      await expect(form.getByText('900-00-10023 사업장을 등록했어요')).toBeVisible();
      await expect(field).toHaveValue('');
      await expect(field).toBeFocused();
      expect(await top(), `폭 ${width}에서 등록한 글이 칸을 밀었다`).toBe(before);

      await field.pressSequentially('9000010023');
      await field.press('Enter');
      await expect(form.getByText('900-00-10023 사업장은 이미 등록돼 있어요')).toBeVisible();
      expect(await top(), `폭 ${width}에서 등록하지 못한 글이 칸을 밀었다`).toBe(before);
      expect(sent).toEqual([{ businessNumber: '9000010023' }, { businessNumber: '9000010023' }]);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow, `폭 ${width}에서 화면이 가로로 넘친다`).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('체험 계정이 없는 운영자', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', SEATS_SESSION_COOKIE_VALUE) });

  test('목록에 링크가 없고, 고객 계정의 화면에는 사업자번호를 넣는 칸이 없다', async ({ page }) => {
    await page.goto('/admin/customers');
    await expect(page.getByRole('heading', { name: '고객', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: '체험 계정', exact: true })).toHaveCount(0);

    await page.goto(`/admin/customers/${CUSTOMER_WORKSPACE_ID}`);
    await expect(page.getByText(`고객 ${CUSTOMER_WORKSPACE_ID}`, { exact: true })).toBeVisible();
    await expect(page.getByRole('form', { name: '사업장 추가' })).toHaveCount(0);
  });
});
