/** @module 책임: 내 계정(`/account`, #1250)의 접은 모습과 다섯 칸의 펼친 모습이 창 크기 열한 가지에서 넘침·겹침·잘림·작은 글자 없이 서는지 확인한다. */
import { test } from '@playwright/test';

import { ACCOUNT_TILES, openAccount } from './support/account/account-page';
import { settled } from './support/home/home-page';
import { expectWindowFit, WINDOW_SIZES } from './support/window-fit';

const FITS = [
  ...['10', '3-nopass'].flatMap((account) => [
    { account, id: null },
    ...ACCOUNT_TILES.map(({ id }) => ({ account, id }))
  ]),
  { account: '0-new', id: null },
  { account: '0-new', id: 'biz' },
  { account: '1', id: null },
  { account: '1-bank', id: 'pass' },
  { account: '1-ending', id: null }
] as const;

for (const { account, id } of FITS) {
  const shape = id === null ? '다섯 칸을 접은' : `${id} 칸을 펼친`;
  test(`${account} 계정의 ${shape} 모습은 창 크기 열한 가지에서 넘침·겹침·잘림·작은 글자가 없다`, async ({
    page
  }) => {
    await openAccount(page, { account, search: id === null ? '' : `?open=${id}` });
    for (const size of WINDOW_SIZES) {
      await page.setViewportSize(size);
      await settled(page);
      await expectWindowFit(page, `${size.width}×${size.height}`);
    }
  });
}
