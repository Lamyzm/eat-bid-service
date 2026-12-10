/**
 * @module 책임: 다시 계산한 성적 응답 하나를 성적 판의 표시 꼴(표지·한 문장·두 줄 합계·달 줄·운영자 사실)로 바꾼다(#444). 표지는 서버가 한
 * 번 내린 판정을 옮길 뿐이고, 여기서는 숫자를 세는 범위와 표시 꼴만 정한다.
 *
 * 두 줄은 서버 판정이 센 달(그달 eatbid 값이 있는 달)만 더한다. 값이 없는 달의 내 낙찰까지 더하면 표지와 두 줄이 서로 다른 공고를 센다.
 */
import { Temporal } from '@eatbid/domain';

import type {
  ValueCheckScoreMonth,
  ValueCheckScoreV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { Verdict } from '@/entities/auction-ledger/utils/ledger-score';
import { sumAtScale } from '@/shared/lib/decimal-sum';
import { groupDigits } from '@/shared/lib/number-format';

import { amountText } from '@/app/(workspace)/review/_utils/report-numbers';

/** 평균 낙찰 수(기대 낙찰)의 소수 자리다(계약 canonicalDecimal 6자리). */
const EXPECTED_SCALE = 6;

export interface CheckSide {
  readonly wins: number;
  /** "1,284만 원"이다. 딴 공고가 없으면 "0원"이다. */
  readonly amountText: string;
  /** "평균 3.3건"의 수 "3.3"이다. */
  readonly averageText: string;
  /** 센 달 가운데 낙찰이 없던 달 수다. */
  readonly emptyMonths: number;
}

export interface CheckMonthRow {
  readonly month: string;
  /** "2026년 1월"·"2월"이다. 해가 바뀌는 달과 첫 줄만 해를 붙인다. */
  readonly label: string;
  readonly mine: { readonly wins: number; readonly amountText: string };
  /** 그달 eatbid 값을 내지 못했으면 null이다. 그런 달은 두 줄과 합계 줄에 넣지 않는다. */
  readonly ours: { readonly wins: number; readonly amountText: string } | null;
}

export interface CheckCard {
  readonly verdict: Verdict;
  /** 표지 아래 한 문장이다. 배수와 표지 방향이 어긋나면 문장을 두지 않는다. */
  readonly headline: string | null;
  /** "2025년 12월~2026년 11월"이다. */
  readonly periodText: string;
  /** 두 줄이 센 공고 수다. */
  readonly auctions: number;
  /** 두 줄이 센 달 수다. */
  readonly countedMonths: number;
  readonly ours: CheckSide;
  readonly mine: CheckSide;
  readonly months: readonly CheckMonthRow[];
  /** 운영자 칸의 사실이다. 업체에 보여 줄 때 빠진다. */
  readonly facts: {
    readonly learnedMonths: number;
    readonly formulaMonths: number;
    readonly computedText: string;
    readonly calculationVersion: string;
    /** "먹힘"·"안 먹힘"·"판단 불가"다. */
    readonly salesText: string;
    /** "1.03배"다. 실제 평균이 0이라 배수를 셀 수 없으면 null이다. */
    readonly multiplierText: string | null;
  };
}

export function kstText(instant: string): string {
  const at = Temporal.Instant.from(instant).toZonedDateTimeISO('Asia/Seoul');
  const minute = String(at.minute).padStart(2, '0');
  return `${at.month}월 ${at.day}일 ${at.hour}:${minute}`;
}

function yearMonthText(month: string): string {
  const [year, value] = month.split('-');
  return `${year}년 ${Number(value)}월`;
}

function monthLabel(month: string, index: number): string {
  const number = Number(month.split('-')[1]);
  return index === 0 || number === 1 ? yearMonthText(month) : `${number}월`;
}

function periodText(months: readonly ValueCheckScoreMonth[]): string {
  const first = months[0];
  const last = months.at(-1);
  if (first === undefined || last === undefined) return '';
  return first.month === last.month
    ? yearMonthText(first.month)
    : `${yearMonthText(first.month)}~${yearMonthText(last.month)}`;
}

/** 소수 6자리 합을 소수 첫째로 보통 반올림한 글이다. Number를 거치지 않는다(AGENTS 15). */
function averageText(units: bigint): string {
  const tenths = (units + BigInt(50_000)) / BigInt(100_000);
  return `${groupDigits(tenths / BigInt(10))}.${tenths % BigInt(10)}`;
}

/** 두 평균의 배수를 소수 첫째로 낸다. 분모가 0이면 null이다. */
function ratioText(top: bigint, bottom: bigint): string | null {
  if (bottom === BigInt(0)) return null;
  const tenths = (top * BigInt(20) + bottom) / (bottom * BigInt(2));
  // 1.0배는 차이를 말하지 못한다. 표지는 금액으로, 배수는 건수로 정해 둘이 이렇게 가까울 수 있다.
  if (tenths <= BigInt(10)) return null;
  return `${tenths / BigInt(10)}.${tenths % BigInt(10)}배`;
}

type Figures = {
  readonly replayWins: number;
  readonly replayAmount: { readonly amount: string };
  readonly expectedWins: string;
};

function sideOf(figures: readonly Figures[]): { side: CheckSide; expected: bigint } {
  const expected = sumAtScale(
    figures.map((figure) => figure.expectedWins),
    EXPECTED_SCALE
  );
  return {
    expected,
    side: {
      wins: figures.reduce((sum, figure) => sum + figure.replayWins, 0),
      amountText: amountText(figures.map((figure) => figure.replayAmount.amount)) ?? '0원',
      averageText: averageText(expected),
      emptyMonths: figures.filter((figure) => figure.replayWins === 0).length
    }
  };
}

function verdictOf(verdict: { readonly mark: string; readonly auctions: number }): Verdict {
  switch (verdict.mark) {
    case 'beats':
      return { kind: 'eatbid-better' };
    case 'falls-short':
      return { kind: 'mine-better' };
    case 'similar':
      return { kind: 'similar' };
    default:
      return { kind: 'not-yet', notices: verdict.auctions };
  }
}

/**
 * 표지 아래 한 문장이다. `비슷해요`에는 문장을 두지 않는다 — 평균이 한쪽으로 기울어도 운으로 생길 수 있는 폭이라는 뜻이라
 * "거의 같다"고 말하면 틀린다(#465 Q5). 배수가 표지와 반대 방향이면 문장을 두지 않는다.
 */
function headlineOf(
  verdict: Verdict,
  verdictMonths: number,
  ours: bigint,
  mine: bigint
): string | null {
  switch (verdict.kind) {
    case 'eatbid-better': {
      const ratio = ours > mine ? ratioText(ours, mine) : null;
      return ratio === null ? null : `평균으로 보면 eatbid 값이 내 값보다 ${ratio} 많이 따요`;
    }
    case 'mine-better': {
      const ratio = mine > ours ? ratioText(mine, ours) : null;
      return ratio === null ? null : `평균으로 보면 내 값이 eatbid 값보다 ${ratio} 많이 따요`;
    }
    case 'not-yet':
      // 까닭은 서버가 센 달 수로 가른다. 공고 수 문턱을 화면이 다시 들지 않는다.
      return verdictMonths < 3
        ? '공고를 넣은 달이 석 달도 안 돼서 아직 알 수 없어요'
        : `공고가 ${groupDigits(verdict.notices)}건뿐이라 아직 알 수 없어요`;
    case 'similar':
    case 'same':
      return null;
  }
}

const SALES_TEXT = { works: '먹힘', 'not-working': '안 먹힘', undecided: '판단 불가' } as const;

export function presentCheckCard(
  score: Extract<ValueCheckScoreV1Response['score'], { kind: 'scored' }>
): CheckCard | null {
  const counted = score.months.flatMap((month) =>
    month.eatbid.state === 'value' ? [{ month, eatbid: month.eatbid }] : []
  );
  if (counted.length === 0) return null;
  const ours = sideOf(counted.map((entry) => entry.eatbid));
  const mine = sideOf(counted.map((entry) => entry.month.actual));
  const verdict = verdictOf(score.verdict);
  const multiplier = score.salesReadiness.multiplier;
  return {
    verdict,
    headline: headlineOf(verdict, score.verdict.months, ours.expected, mine.expected),
    periodText: periodText(score.months),
    auctions: counted.reduce((sum, entry) => sum + entry.month.auctionCount, 0),
    countedMonths: counted.length,
    ours: ours.side,
    mine: mine.side,
    months: score.months.map((month, index) => ({
      month: month.month,
      label: monthLabel(month.month, index),
      mine: {
        wins: month.actual.replayWins,
        amountText: amountText([month.actual.replayAmount.amount]) ?? '0원'
      },
      ours:
        month.eatbid.state === 'value'
          ? {
              wins: month.eatbid.replayWins,
              amountText: amountText([month.eatbid.replayAmount.amount]) ?? '0원'
            }
          : null
    })),
    facts: {
      learnedMonths: counted.filter((entry) => entry.eatbid.kind === 'learned').length,
      formulaMonths: counted.filter((entry) => entry.eatbid.kind === 'formula').length,
      computedText: kstText(score.computedAt),
      calculationVersion: score.calculationVersion,
      salesText: SALES_TEXT[score.salesReadiness.readiness],
      multiplierText: multiplier === null ? null : `${multiplier}배`
    }
  };
}
