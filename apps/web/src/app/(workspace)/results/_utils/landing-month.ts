/**
 * @module 책임: 결과 첫 화면(달을 고르지 않은 주소)이 이번 달에 넣은 공고가 없을 때 대신 열 지난달을 고른다(#1157). 이용권이 없는 계정도
 * 지난 결과와 eatbid 추천값은 보이므로, 빈 이번 달 대신 가장 최근의 넣은 공고가 있는 달이 첫 화면이 된다.
 */
import type { MyAuctionLedgerV1Response } from '@eatbid/contracts/api/v1/me';

import type { MyLedgerConditions } from '@/api/account';

/**
 * 대신 열 달(`YYYY-MM`)이다. 달·사업장·결과를 고른 주소는 사용자가 고른 화면이라 건드리지 않는다. 이번 달에 결과 줄도 개찰 전 줄도 없을
 * 때만 고르고, 넣은 공고가 있는 지난달이 없으면 null(빈 이번 달 그대로)이다.
 */
export function landingMonthOf(
  conditions: MyLedgerConditions,
  ledger: Pick<MyAuctionLedgerV1Response, 'month' | 'months' | 'summary' | 'beforeOpening'>
): string | null {
  if (conditions.month !== null || conditions.businessIds.length > 0 || conditions.result !== null)
    return null;
  if (ledger.summary.total > 0 || (ledger.beforeOpening?.total ?? 0) > 0) return null;
  const earlier = ledger.months
    .filter((chip) => chip.month < ledger.month && chip.count > 0)
    .map((chip) => chip.month)
    .sort();
  return earlier[earlier.length - 1] ?? null;
}
