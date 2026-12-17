/**
 * @module 책임: 결과 화면 주소의 조건(개찰 달·사업장 하나·결과 말) nuqs parser와, 주소 값을 계약 조건으로 좁히는 규칙을 소유한다.
 *
 * 조건이 주소에 있어야 공고 상세로 갔다가 뒤로 돌아왔을 때 같은 달·같은 칩의 목록과 스크롤 자리로 돌아온다.
 */
import {
  MY_AUCTION_LEDGER_RESULTS,
  myAuctionLedgerConditionQuerySchema
} from '@eatbid/contracts/api/v1/me';
import { parseAsString, parseAsStringLiteral } from 'nuqs/server';

import type { MyLedgerConditions } from '@/api/account';

export const resultsSearchParsers = {
  /** 개찰 KST 달 `YYYY-MM`. 없으면 이번 달이다. */
  m: parseAsString,
  /** 고른 사업장 id 하나. 없으면 계정의 모든 사업장이다. */
  biz: parseAsString,
  result: parseAsStringLiteral(MY_AUCTION_LEDGER_RESULTS)
};

export interface ResultsSearch {
  readonly m: string | null;
  readonly biz: string | null;
  readonly result: (typeof MY_AUCTION_LEDGER_RESULTS)[number] | null;
}

const shape = myAuctionLedgerConditionQuerySchema.shape;

/**
 * 손으로 고친 주소의 틀린 값은 그 축을 버린다. 서버에 보내면 400이라 화면 전체가 실패가 된다. 남의 사업장 번호는 형식이 맞아 서버까지
 * 가고 서버가 403으로 막는다(화면이 가린 값을 믿지 않는다).
 */
export function businessIdsOf(search: Pick<ResultsSearch, 'biz'>): readonly string[] {
  if (search.biz === null) return [];
  const parsed = shape.businessId.safeParse([search.biz]);
  return parsed.success && parsed.data !== undefined ? parsed.data : [];
}

export function ledgerConditionsOf(search: ResultsSearch): MyLedgerConditions {
  const month = search.m === null ? null : shape.month.safeParse(search.m);
  return {
    month: month?.success === true && month.data !== undefined ? month.data : null,
    businessIds: businessIdsOf(search),
    result: search.result
  };
}

/** 오늘 띠의 조건이다. 사업장 고름은 따르고 달·결과 칩은 따르지 않는다 — 띠는 늘 오늘이 든 달의 모든 결과를 센다. */
export function todayConditionsOf(conditions: MyLedgerConditions): MyLedgerConditions {
  return { month: null, businessIds: conditions.businessIds, result: null };
}

/** 고른 조건이 곧 오늘 띠의 조건이면 띠는 목록과 같은 줄(즉시 반영 포함)을 읽는다. */
export function isTodayConditions(conditions: MyLedgerConditions): boolean {
  return conditions.month === null && conditions.result === null;
}

/**
 * 달 탭의 주소다. 이번 달은 달을 싣지 않는다 — 같은 화면이 두 주소(`/results`·`/results?m=2026-12`)를 가지면 오늘 띠가 목록과 같은
 * 줄을 읽는지 가를 수 없다. 고른 사업장은 이어 가고 결과 칩은 푼다(달마다 칩 건수가 달라 0건 칩에 갇힐 수 있다).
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
