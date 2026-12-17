/**
 * @module 책임: 업체가 넣은 공고 줄(`listFirmBids`)을 표 줄(개찰일·학교·이 업체 값·결과·낙찰과 차이·낙찰 값·하한선·낙찰 업체·참여)로 바꾼다(#1005).
 * 값 셋은 기초금액 대비 %를 소수 셋으로, 차이는 부호 붙은 %p로 쓴다.
 */
import type { FirmBidRowWire } from '@eatbid/contracts/api/v1/firms';
import { Temporal } from '@eatbid/domain';
import { dayText } from '@eatbid/state-words';

import { buildAuctionRoute } from '@/routing/auction';
import {
  formatCount,
  formatPercentPointDelta,
  formatValuePercent
} from '@/shared/lib/number-format';

import { rateDifference } from '@/app/(workspace)/firms/[supplierPartyId]/_utils/rate-math';
import type { MyFirms } from '@/app/(workspace)/firms/[supplierPartyId]/_utils/present-firm';
import type {
  FirmBidRowView,
  FirmBidsView
} from '@/app/(workspace)/firms/[supplierPartyId]/_utils/firm-view';

const KST = 'Asia/Seoul';

function percentOrDash(rate: { readonly value: string } | null): string {
  return rate === null ? '–' : formatValuePercent(rate.value);
}

/**
 * 결과 칸이다. 하한미달은 하한선보다 얼마나 아래였는지를 함께 말한다 — `하한미달`만으로는 아깝게 떨어졌는지 알 수 없다. 낙찰 결정이 없으면
 * `유찰`, 하한율이나 예정가격을 몰라 가를 수 없으면 `모름`이다(AGENTS 3).
 */
function resultOf(row: FirmBidRowWire): Pick<FirmBidRowView, 'resultText' | 'resultTone'> {
  switch (row.result) {
    case 'awarded':
      return { resultText: '낙찰', resultTone: 'awarded' };
    case 'above-floor':
      return { resultText: '하한 위', resultTone: 'plain' };
    case 'below-floor':
      if (row.bidRate === null || row.dayFloorBidRate === null)
        return { resultText: '하한미달', resultTone: 'below' };
      return {
        resultText: `하한보다 ${formatPercentPointDelta(rateDifference(row.dayFloorBidRate.value, row.bidRate.value)).replace(/^\+/u, '')} 아래`,
        resultTone: 'below'
      };
    case 'not-awarded':
      return { resultText: '유찰', resultTone: 'plain' };
    case 'unknown':
      return { resultText: '모름', resultTone: 'plain' };
  }
}

/** 낙찰과 차이는 하한 위에서만 뜻이 있다 — 하한미달 값은 낙찰 값과 견줄 자리가 아니라 `–`다. */
function gapOf(row: FirmBidRowWire): string {
  if (row.result === 'below-floor' || row.bidRate === null || row.awardedBidRate === null)
    return '–';
  return formatPercentPointDelta(rateDifference(row.bidRate.value, row.awardedBidRate.value));
}

export function presentFirmBid(
  row: FirmBidRowWire,
  today: Temporal.PlainDate,
  mine: MyFirms
): FirmBidRowView {
  const own = row.winner === null ? undefined : mine.get(row.winner.supplierPartyId);
  return {
    key: row.auctionId,
    dateText: dayText(
      Temporal.Instant.from(row.openedAt).toZonedDateTimeISO(KST).toPlainDate(),
      today
    ),
    school: row.organization.name ?? '이름 모를 학교',
    href: buildAuctionRoute({ auctionId: row.auctionId }),
    organizationId: row.organization.organizationId,
    valueText: percentOrDash(row.bidRate),
    ...resultOf(row),
    gapText: gapOf(row),
    awardedText: percentOrDash(row.awardedBidRate),
    floorText: percentOrDash(row.dayFloorBidRate),
    winner:
      row.winner === null
        ? null
        : { name: own ?? row.winner.name ?? '이름 모름', mine: own !== undefined },
    participantsText: formatCount(row.submissionCount, '곳'),
    awarded: row.result === 'awarded'
  };
}

/** 표 줄 전부다. 서버가 더 가진 줄이 있으면 한 줄로 알린다 — 표가 넣은 공고 전부라고 읽히지 않게 한다. */
export function presentFirmBids(input: {
  readonly rows: readonly FirmBidRowWire[];
  readonly totalCount: number;
  readonly asOf: string;
  readonly mine: MyFirms;
}): FirmBidsView {
  const today = Temporal.Instant.from(input.asOf).toZonedDateTimeISO(KST).toPlainDate();
  const rows = input.rows.map((row) => presentFirmBid(row, today, input.mine));
  return {
    rows,
    totalCount: input.totalCount,
    truncatedNote:
      input.totalCount > rows.length
        ? `최근 ${formatCount(rows.length)}만 보여요. 전체는 ${formatCount(input.totalCount)}이에요.`
        : null
  };
}
