/**
 * @module 책임: 결과 화면 주소의 조건(개찰 달·사업장 하나·결과 말·찾기 글·묶는 기준) nuqs parser와, 주소 값을 계약 조건으로 좁히는 규칙을
 * 소유한다.
 *
 * 조건이 주소에 있어야 공고 상세로 갔다가 뒤로 돌아왔을 때 같은 달·같은 칩·같은 묶음의 목록과 스크롤 자리로 돌아온다.
 */
import {
  MY_AUCTION_LEDGER_RESULTS,
  myAuctionLedgerConditionQuerySchema,
  myAuctionLedgerQuerySchema
} from '@eatbid/contracts/api/v1/me';
import { parseAsString, parseAsStringLiteral } from 'nuqs/server';

import type { MyLedgerConditions } from '@/api/account';

/** 목록을 묶는 기준이다. 주소에 없으면 개찰일로 묶는다. */
export const RESULTS_GROUPS = ['day', 'result'] as const;
export type ResultsGroup = (typeof RESULTS_GROUPS)[number];

export const resultsSearchParsers = {
  /** 개찰 KST 달 `YYYY-MM`. 없으면 이번 달이다. */
  m: parseAsString,
  /** 고른 사업장 id 하나. 없으면 계정의 모든 사업장이다. */
  biz: parseAsString,
  result: parseAsStringLiteral(MY_AUCTION_LEDGER_RESULTS),
  /** 학교 이름·공고번호 찾기 글. */
  q: parseAsString,
  group: parseAsStringLiteral(RESULTS_GROUPS)
};

export interface ResultsSearch {
  readonly m: string | null;
  readonly biz: string | null;
  readonly result: (typeof MY_AUCTION_LEDGER_RESULTS)[number] | null;
  readonly q: string | null;
}

const shape = myAuctionLedgerConditionQuerySchema.shape;
const searchShape = myAuctionLedgerQuerySchema.shape.q;

/**
 * 손으로 고친 주소의 틀린 값은 그 축을 버린다. 서버에 보내면 400이라 화면 전체가 실패가 된다. 남의 사업장 번호는 형식이 맞아 서버까지
 * 가고 서버가 403으로 막는다(화면이 가린 값을 믿지 않는다).
 */
export function businessIdsOf(search: Pick<ResultsSearch, 'biz'>): readonly string[] {
  if (search.biz === null) return [];
  const parsed = shape.businessId.safeParse([search.biz]);
  return parsed.success && parsed.data !== undefined ? parsed.data : [];
}

/** 찾기 글은 앞뒤 빈칸을 떼고, 비었거나 계약 길이를 넘으면 버린다(400으로 화면 전체가 실패하지 않게). */
export function searchTextOf(search: Pick<ResultsSearch, 'q'>): string | null {
  const text = search.q?.trim() ?? '';
  if (text === '') return null;
  const parsed = searchShape.safeParse(text);
  return parsed.success && parsed.data !== undefined ? parsed.data : null;
}

export function ledgerConditionsOf(search: ResultsSearch): MyLedgerConditions {
  const month = search.m === null ? null : shape.month.safeParse(search.m);
  return {
    month: month?.success === true && month.data !== undefined ? month.data : null,
    businessIds: businessIdsOf(search),
    result: search.result,
    q: searchTextOf(search)
  };
}

/** 머리 `오늘 개찰` 줄의 조건이다. 사업장 고름은 따르고 달·결과 칩·찾기는 따르지 않는다 — 늘 오늘이 든 달의 모든 결과를 센다. */
export function todayConditionsOf(conditions: MyLedgerConditions): MyLedgerConditions {
  return { month: null, businessIds: conditions.businessIds, result: null, q: null };
}

/** 고른 조건이 곧 오늘 줄의 조건이면 오늘 줄은 목록과 같은 줄(즉시 반영 포함)을 읽는다. */
export function isTodayConditions(conditions: MyLedgerConditions): boolean {
  return conditions.month === null && conditions.result === null && conditions.q === null;
}

/** 이번 달의 한 결과 말만 보는 주소다(머리 `명단 대기 N건` 칩). 고른 사업장은 이어 간다. */
export function resultHref(
  result: (typeof MY_AUCTION_LEDGER_RESULTS)[number],
  businessIds: readonly string[]
): `/results?${string}` {
  const query = new URLSearchParams();
  const [business] = businessIds;
  if (business !== undefined) query.set('biz', business);
  query.set('result', result);
  return `/results?${query.toString()}`;
}

/**
 * 달 칩의 주소다. 이번 달은 달을 싣지 않는다 — 같은 화면이 두 주소(`/results`·`/results?m=2026-12`)를 가지면 오늘 줄이 목록과 같은
 * 줄을 읽는지 가를 수 없다. 고른 사업장은 이어 가고 결과 칩·찾기는 푼다(달마다 칩 건수가 달라 0건 칩에 갇힐 수 있다).
 */
export function monthHref(
  month: string,
  latest: string,
  businessIds: readonly string[]
): `/results` | `/results?${string}` {
  const query = new URLSearchParams();
  if (month !== latest) query.set('m', month);
  const [business] = businessIds;
  if (business !== undefined) query.set('biz', business);
  const text = query.toString();
  return text === '' ? '/results' : `/results?${text}`;
}
