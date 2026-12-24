/**
 * @module 책임: 업체 찾기 route에서 주소의 검색어·커서를 읽어 업체 찾기 한 쪽을 주입받은 조회로 묻고, 빈 검색·짧은 검색·이용권 없음·오늘 횟수
 * 다 씀·결과를 화면 상태 하나로 모은다(#1005).
 *
 * 조회를 주입받는 까닭은 RSC의 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 두 글자 아래는 서버를 부르지 않는다 — 계약이 400으로
 * 거절하고, 하루 검색 횟수도 쓰지 않아야 한다.
 */
import { firmSearchTextSchema, type FirmSearchQuery } from '@eatbid/contracts/api/v1/firms';

import type { FirmSearchRead } from '@/api/firms/server';

import { presentFirmResults, type FirmResultsView } from './_search/utils/present-firm-results';

export type FirmSearchView =
  | { readonly kind: 'idle'; readonly q: '' }
  | { readonly kind: 'short'; readonly q: string }
  | { readonly kind: 'no-pass'; readonly q: string }
  | { readonly kind: 'limit'; readonly q: string }
  | { readonly kind: 'ready'; readonly q: string; readonly results: FirmResultsView };

export interface Dependencies {
  readonly q: string | string[] | undefined;
  readonly cursor: string | string[] | undefined;
  readonly search: (input: {
    readonly q: string;
    readonly cursor?: string;
    readonly include: NonNullable<FirmSearchQuery['include']>;
  }) => Promise<FirmSearchRead>;
}

/**
 * 표의 `주로 낸 지역` 칸과 지역 조건이 `main-area`를 읽는다(시안 core9 firm-search). 이름 같은 업체를 가를 유일한 칸이다. `collected`는 숫자가 어느 수집까지
 * 담았는지이고 결과 위의 기준 시각이 읽는다(#1359).
 */
const INCLUDE: NonNullable<FirmSearchQuery['include']> = ['main-area', 'collected'];

/** 커서는 앞 쪽 마지막 업체의 숫자 id다(ADR 0018). 꼴이 틀리면 첫 쪽으로 읽는다 — 손으로 고친 주소가 400 화면이 되지 않게 한다. */
const CURSOR = /^[1-9]\d{0,18}$/;

function single(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

export async function loadFirmSearch(dependencies: Dependencies): Promise<FirmSearchView> {
  const q = single(dependencies.q).trim();
  if (q === '') return { kind: 'idle', q: '' };
  const parsed = firmSearchTextSchema.safeParse(q);
  if (!parsed.success) return { kind: 'short', q };
  const cursor = single(dependencies.cursor);
  const first = await dependencies.search(
    CURSOR.test(cursor)
      ? { q: parsed.data, cursor, include: INCLUDE }
      : { q: parsed.data, include: INCLUDE }
  );
  // 사라진 커서는 첫 쪽으로 다시 읽는다. 다음 쪽이 오류 화면이 되지 않게 한다.
  const read =
    first.kind === 'stale-cursor'
      ? await dependencies.search({ q: parsed.data, include: INCLUDE })
      : first;
  if (read.kind === 'stale-cursor') throw new Error('커서 없는 업체 찾기가 사라진 커서를 냈다');
  if (read.kind === 'limit') return { kind: 'limit', q };
  if (read.response.state === 'no-pass') return { kind: 'no-pass', q };
  return { kind: 'ready', q, results: presentFirmResults(parsed.data, read.response) };
}
