/**
 * @module 책임: 결과 화면 주소의 검색 값(보는 단위·달·날·누른 사업장 칸)을 nuqs parser로 읽고, 같은 이름으로 주소를 다시 만든다.
 *
 * 읽는 쪽과 만드는 쪽이 한 파일에 있어야 이름이 어긋나지 않는다. 기본값(이번 달 보기, 칸 안 누름)은 주소에서 뺀다 — 같은 화면이
 * 두 주소를 갖지 않게 한다.
 */
import { parseAsString, parseAsStringLiteral } from 'nuqs/server';

import { RESULT_STATES, type ResultState } from '@/entities/auction-ledger/utils/ledger-result';

export const resultSearchParsers = {
  unit: parseAsStringLiteral(['month', 'day'] as const),
  /** `2026-12` 꼴이다. */
  month: parseAsString,
  /** `2026-12-07` 꼴이다. */
  day: parseAsString,
  /** 누른 칸의 사업장 id다. */
  firm: parseAsString,
  state: parseAsStringLiteral(RESULT_STATES)
};

export interface ResultSearch {
  readonly unit: 'month' | 'day' | null;
  readonly month: string | null;
  readonly day: string | null;
  readonly firm: string | null;
  readonly state: ResultState | null;
}

export type ResultRoute = '/today' | `/today?${string}`;

export function buildResultRoute(search: Partial<ResultSearch>): ResultRoute {
  const query = new URLSearchParams();
  if (search.unit === 'day') query.set('unit', 'day');
  if (search.unit === 'day' && search.day) query.set('day', search.day);
  if (search.unit !== 'day' && search.month) query.set('month', search.month);
  if (search.firm && search.state) {
    query.set('firm', search.firm);
    query.set('state', search.state);
  }
  const text = query.toString();
  return text === '' ? '/today' : `/today?${text}`;
}
