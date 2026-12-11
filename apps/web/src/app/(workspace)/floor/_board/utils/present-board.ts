/**
 * @module 책임: 심화 분석 응답의 공고 줄을 투찰률 그래프 입력(공고 하나 = 하한·낙찰 값·내 값)으로 옮기고, 머리 숫자 넷을 그래프 아래 달
 * 칸과 같은 셈(`rateMonths`)에서 낸다.
 *
 * 머리 숫자를 줄에서 따로 세면 달 칸을 더한 값과 어긋난다(#313 인수 기준). 그래서 공고 수·넣은 공고·하한미달은 달 칸 합이고, 평균은
 * 같은 공고 점들에서 같은 반올림(`averageMilli`)으로 낸다.
 */
import { Temporal } from '@eatbid/domain';
import type { AreaAnalysisRowWire } from '@eatbid/contracts/api/v1/me';

import { shownRate } from '@/entities/auction-ledger/utils/ledger-result';
import { rateMonths, rateTotals } from '@/entities/rate-chart/utils/rate-months';
import {
  averageMilli,
  farExcludedText,
  isFarFromFloor,
  milliOf,
  milliText,
  type RateNotice
} from '@/entities/rate-chart/utils/rate-values';
import { formatCount } from '@/shared/lib/number-format';

const KST = 'Asia/Seoul';
const GAP = '–';

function rateOf(rate: string) {
  return { value: shownRate(rate), unit: 'percentage-points' as const };
}

/**
 * 그래프에 놓을 공고다. 이 공고 하한을 모르는 줄(하한율·예정가격 미관측)은 점을 놓을 자리가 없어 뺀다 — 그 수는 `unplaced`로 따로 센다.
 */
export function noticesOf(rows: readonly AreaAnalysisRowWire[]): {
  readonly notices: readonly RateNotice[];
  readonly unplaced: number;
} {
  const notices = rows.flatMap((row): RateNotice[] => {
    if (row.floor === null) return [];
    const winning = row.outcome.state === 'awarded' ? row.outcome.winning : null;
    return [
      {
        id: row.auctionId,
        closedOn: Temporal.Instant.from(row.openedAt).toZonedDateTimeISO(KST).toPlainDate(),
        label: row.organization.label,
        floor: rateOf(row.floor.rate.value),
        winning: winning === null ? null : rateOf(winning.rate.value),
        mine: row.own?.value == null ? null : rateOf(row.own.value.rate.value),
        mineWon: row.own?.won === true
      }
    ];
  });
  return { notices, unplaced: rows.length - notices.length };
}

export interface HeadCell {
  readonly label: string;
  readonly value: string;
  /** 칸 아래 근거 줄이다. 한 줄에 사실 하나다 — 숫자를 `·`로 잇지 않는다. */
  readonly details: readonly string[];
  /** 그래프에서 이 칸과 짝인 표식(낙찰 값 선·내 값 선·하한선 띠·하한미달 점)이다. */
  readonly mark: 'winning' | 'mine' | 'floor' | 'below';
}

export interface BoardHead {
  readonly cells: readonly HeadCell[];
}

const percent = (value: number | null) => (value === null ? GAP : `${milliText(value)}%`);

/** 머리 칸 넷(낙찰 값 평균·내 값 평균·하한선 범위·하한미달)이다. */
export function presentHead(input: {
  readonly months: readonly Temporal.PlainYearMonth[];
  readonly notices: readonly RateNotice[];
  readonly failed: number;
}): BoardHead {
  const months = rateMonths(input.months, input.notices, null);
  const totals = rateTotals(months);
  const winning = input.notices.flatMap((notice) =>
    notice.winning === null ? [] : [milliOf(notice.winning)]
  );
  // 내 값 평균은 달 평균 선과 같이 동떨어진 값을 빼고 낸다(#788). 뺀 수는 근거 줄이 말한다.
  const mine = input.notices.flatMap((notice) =>
    notice.mine === null || isFarFromFloor(notice) ? [] : [milliOf(notice.mine)]
  );
  const mineFar = input.notices.filter(isFarFromFloor).length;
  const floors = input.notices.map((notice) => milliOf(notice.floor));
  const submitted = totals.submitted ?? 0;
  const below = totals.belowFloor ?? 0;
  return {
    cells: [
      {
        label: '낙찰 값 평균',
        value: percent(averageMilli(winning)),
        details: [`낙찰 ${formatCount(winning.length)}`, `유찰 ${formatCount(input.failed)} 제외`],
        mark: 'winning'
      },
      {
        label: '내 값 평균',
        value: percent(averageMilli(mine)),
        details: [
          `넣은 공고 ${formatCount(submitted)}`,
          ...(mineFar > 0 ? [farExcludedText(mineFar)] : [])
        ],
        mark: 'mine'
      },
      {
        label: '하한선 범위',
        value:
          floors.length === 0
            ? GAP
            : `${milliText(Math.min(...floors))}~${milliText(Math.max(...floors))}%`,
        details: [
          `공고 ${formatCount(totals.noticeCount)}`,
          `평균 ${percent(averageMilli(floors))}`
        ],
        mark: 'floor'
      },
      {
        label: '하한미달',
        value: formatCount(below),
        details: [`넣은 공고 ${formatCount(submitted)} 중`],
        mark: 'below'
      }
    ]
  };
}
