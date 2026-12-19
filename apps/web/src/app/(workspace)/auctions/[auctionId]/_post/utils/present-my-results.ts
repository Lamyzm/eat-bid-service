/**
 * @module 책임: 공고 하나의 내 결과 응답(사업장마다 결과 말·넣은 값·개찰 순위·낙찰과 차이·개찰 당시 eatbid 값)을 오른쪽 `내 결과` 칸 표시 모델로
 * 옮긴다. 결과 말은 서버가 정했고 여기서 다시 판정하지 않는다.
 */
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import type { RowMarkKind } from '@/entities/row-mark/components/row-mark';
import {
  formatBidValuePercent,
  formatCount,
  formatPercentPointDelta,
  formatValuePercent
} from '@/shared/lib/number-format';

import { differenceOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import type { BusinessRef } from '@/app/(workspace)/auctions/[auctionId]/_utils/my-businesses';
import type { MyResultView, MyResultsView } from './post-view';

type OpenedRow = Extract<MyAuctionOutcomeV1Response, { state: 'opened' }>['rows'][number];

const MARK: Record<Exclude<OpenedRow['result'], 'not-bid'>, RowMarkKind> = {
  won: 'my-win',
  'above-floor': 'above-floor',
  'below-floor': 'under-floor',
  failed: 'failed',
  unknown: 'result-unknown',
  'roster-pending': 'roster-waiting'
};

const WORD: Record<Exclude<OpenedRow['result'], 'not-bid'>, string> = {
  won: '낙찰',
  'above-floor': '하한 위',
  'below-floor': '하한미달',
  failed: '유찰',
  unknown: '결과 모름',
  'roster-pending': '명단 나오기 전'
};

/** 부호 없는 %p 글이다. 문장에서는 `아래`·`위` 낱말이 방향을 말한다. */
function unsigned(pp: string): string {
  return formatPercentPointDelta(pp).replace(/^[+−]/, '');
}

function linesOf(
  row: OpenedRow,
  result: Exclude<OpenedRow['result'], 'not-bid'>,
  floor: string | null
): string[] {
  const head =
    row.rank === null
      ? WORD[result]
      : `${WORD[result]} · 개찰 순위 ${row.rank.rank}위 · 참여 ${formatCount(row.rank.of, '곳')}`;
  const lines = [head];
  if (result === 'below-floor' && row.bid !== null && floor !== null)
    lines.push(`하한보다 ${unsigned(differenceOf(row.bid.rate.value, floor))} 아래`);
  else if (result === 'above-floor' && row.gapPp !== null)
    lines.push(`낙찰과 ${formatPercentPointDelta(row.gapPp.value)}`);
  return lines;
}

/**
 * 개찰 당시 eatbid 값 줄이다. 지난 공고의 값은 이용권과 상관없이 보인다(12-14 결정, #1150) — 이용권 밖 달이었으면 그 달이 오기 전에 미리 계산해 둔
 * 이용권 전 값을 보이고, 받은 값이 아니므로 같게·다르게는 견주지 않는다. 값이 없는 줄(88% 공고처럼 원래 값을 드리지 않는 공고, 미리 낸 값이
 * 없는 달)은 줄을 두지 않는다. 지난 공고에 `계산 전`·`이용권 없음`이라 쓰면 틀린 말이 된다.
 */
function shownOf(row: OpenedRow): MyResultView['shown'] {
  const shown = row.shownValue;
  if (shown.state === 'none') {
    const prior = row.beforePass ?? null;
    return prior === null
      ? null
      : { valueText: formatBidValuePercent(prior.value.rate.value), rest: '' };
  }
  const same = row.sameAsShown === null ? '' : row.sameAsShown ? ' · 같게 넣음' : ' · 다르게 넣음';
  return { valueText: formatBidValuePercent(shown.value.rate.value), rest: same };
}

export function presentMyResults(
  businesses: readonly BusinessRef[],
  outcome: Extract<MyAuctionOutcomeV1Response, { state: 'opened' }>
): MyResultsView {
  const rows = new Map(outcome.rows.map((row) => [row.businessId, row]));
  const floor = outcome.floor?.rate.value ?? null;
  const results: MyResultView[] = [];
  const notBid: { businessId: string; name: string }[] = [];
  for (const business of businesses) {
    const row = rows.get(business.businessId);
    if (row === undefined) continue;
    const result = row.result;
    if (result === 'not-bid') {
      notBid.push({ businessId: business.businessId, name: business.name });
      continue;
    }
    results.push({
      businessId: business.businessId,
      number: business.number,
      name: business.name,
      mark: MARK[result],
      valueText: row.bid === null ? null : formatValuePercent(row.bid.rate.value),
      statusText: null,
      lines: linesOf(row, result, floor),
      pendingLines: 0,
      shown: shownOf(row),
      under: result === 'below-floor'
    });
  }
  return { results, notBid };
}

/** 명단 대기 동안의 내 결과다. 넣었는지도 아직 모르므로 사업장마다 `명단 나오기 전` 한 줄이다. */
export function presentWaitingResults(
  businesses: readonly BusinessRef[],
  businessIds: readonly string[]
): MyResultsView {
  const ids = new Set(businessIds);
  return {
    results: businesses
      .filter((business) => ids.has(business.businessId))
      .map((business) => ({
        businessId: business.businessId,
        number: business.number,
        name: business.name,
        mark: 'roster-waiting' as const,
        valueText: null,
        statusText: '명단 나오기 전',
        // core9 시안: 상태는 오른쪽 `명단 나오기 전`(#1136 문장), 줄은 `내 값 –`과 결과 줄 자리 둘.
        lines: ['내 값 –'],
        pendingLines: 2,
        shown: null,
        under: false
      })),
    notBid: []
  };
}
