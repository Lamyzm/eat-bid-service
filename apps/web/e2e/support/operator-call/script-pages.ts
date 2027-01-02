/** @module 책임: 통화 대본의 고치는 칸을 여는 법과 그 안의 항목을 찾는 법을 대본 시험들에 똑같이 준다(#1693). */
import { operatorCallScriptV1Operations } from '@eatbid/contracts/api/v1/operator';
import { expect, type Page } from '@playwright/test';

import { hydrated } from '../hydrated';
import { button, main } from './pages';
import { FIRST_SCRIPT } from './script';

export const editor = (page: Page) => main(page).getByRole('form', { name: '통화 대본 고치기' });
export const item = (page: Page, name: string) =>
  editor(page)
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name, exact: true }) });
export const spoken = (page: Page, at: number) =>
  item(page, `${at}번 할 말`).getByRole('textbox', { name: '할 말', exact: true });

/** 고치는 사이에 다른 담당자가 먼저 저장한 것과 같다. */
export const saveByOther = (page: Page, text: string) =>
  page.request.put(operatorCallScriptV1Operations.setOperatorCallScript.openApiPath, {
    data: {
      basedOnChangeId: '1',
      script: { ...FIRST_SCRIPT, steps: [{ title: '다른 글', text }] }
    }
  });

export async function openEditor(
  page: Page,
  open: () => Promise<unknown> = () => page.goto('/admin/firms/script')
) {
  await open();
  await hydrated(button(page, '고치기'));
  await button(page, '고치기').click();
  await expect(editor(page).getByRole('heading', { name: '통화 순서' })).toBeFocused();
}
