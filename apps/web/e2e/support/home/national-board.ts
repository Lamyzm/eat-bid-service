/** 전국 현황판 시험이 함께 쓰는 화면 손잡이와 셈이다. 기대하는 수는 응답이 아니라 원천 줄(`national/source.ts`)에서 다시 센다. */
import type { Page, Request } from '@playwright/test';

import {
  FIXTURE_SIDOS,
  sidoId,
  sigunguId
} from '../../../src/app/(workspace)/home/__fixtures__/national-regions';
import { nationalRows } from '../home-national-fixture';
import { countIn, type PickedRegion } from '../national/regions';
import { frame, sheet } from './home-page';
import { HOME_TODAY } from './source';

export const board = (page: Page) => frame(page, 'national');
export const listTitle = (page: Page) => sheet(page).getByRole('heading', { level: 3 });
/** 지금 보이는 소식이다. `더 보기` 뒤에 있는 줄은 세지 않는다. */
export const rows = (page: Page) =>
  sheet(page).locator('[data-slot="feed-row"]').filter({ visible: true });
export const groups = (page: Page) => sheet(page).getByRole('group');
export const newsButton = (page: Page, name: string) =>
  board(page)
    .getByRole('group', { name: '볼 소식' })
    .getByRole('button', { name: new RegExp(`^${name} `) });
export const sidoMap = (page: Page) => board(page).getByRole('group', { name: '시도 고르기' });
export const sidoLabels = (page: Page) => board(page).locator('[data-slot="sido-labels"] > span');
export const tiles = (page: Page) => board(page).getByRole('group', { name: /시군구 고르기$/ });
export const listScroll = (page: Page) => sheet(page).locator('[data-slot="tile-sheet-scroll"]');

export const items = (count: number) => `${count.toLocaleString('ko-KR')}건`;
export const numberIn = (text: string | null) => Number((text ?? '').replace(/[^\d]/g, ''));
export const sumOf = (texts: readonly (string | null)[]) =>
  texts.reduce((sum, text) => sum + numberIn(text), 0);

/** 목록의 묶음이 저마다 말하는 건수를 더한다. */
export async function listedCount(page: Page): Promise<number> {
  const heads = await groups(page).getByRole('heading').allTextContents();
  return sumOf(heads.map((head) => /([\d,]+)건/.exec(head)?.[1] ?? null));
}

/** 이름으로 시도와 시군구의 id를 찾는다. */
export function regionOf(sidoName: string, ...sigunguNames: readonly string[]): PickedRegion {
  const sido = FIXTURE_SIDOS.find(({ name }) => name === sidoName);
  if (sido === undefined) throw new Error(`시험 자료에 없는 시도다: ${sidoName}`);
  const sigungus = sigunguNames.map((wanted) => {
    const found = sido.sigungus.find(([, name]) => name === wanted);
    if (found === undefined) throw new Error(`시험 자료에 없는 시군구다: ${wanted}`);
    return sigunguId(found[0]);
  });
  return { sido: sidoId(sido.code), ...(sigungus.length === 0 ? {} : { sigungus }) };
}

export const countsOf = (picked: PickedRegion = {}, scene: 'usual' | 'unplaced' = 'usual') =>
  countIn(nationalRows(scene), picked, HOME_TODAY);

const keepIntake = (into: string[]) => (request: Request) => {
  const { pathname, search } = new URL(request.url());
  if (pathname.startsWith('/api/v1/intake/')) into.push(pathname.split('/').at(-1) + search);
};

/**
 * 이 뒤의 수집 읽기를 주소로 모은다. `sent`는 나간 것이고 `done`은 답까지 받은 것이다. 개발 서버의 StrictMode는 칸이 붙을 때 가던 요청을 끊고 다시 부르므로 몇
 * 번 읽었는지는 `done`으로 센다.
 */
export function watchIntakeReads(page: Page): {
  readonly sent: readonly string[];
  readonly done: readonly string[];
} {
  const sent: string[] = [];
  const done: string[] = [];
  page.on('request', keepIntake(sent));
  page.on('requestfinished', keepIntake(done));
  return { sent, done };
}
