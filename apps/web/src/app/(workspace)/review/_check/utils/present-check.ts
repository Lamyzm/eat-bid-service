/**
 * @module 책임: 운영자가 둘러보는 업체의 다시 계산한 성적 칸(#444)을 확인 대상 상태와 재생 성적 응답에서 그 칸의 갈래 하나로 만든다. 표지는
 * 서버가 한 번 내린 판정을 옮길 뿐이고, 여기서는 두 줄 합계·달 줄·운영자 사실의 표시 꼴만 정한다.
 *
 * 두 줄은 서버 판정이 센 달(그달 eatbid 값이 있는 달)만 더한다. 값이 없는 달의 내 낙찰까지 더하면 표지와 두 줄이 서로 다른 공고를 센다.
 */
import { Temporal } from '@eatbid/domain';

import {
  operatorValueCheckV1Operations,
  type ValueCheckScoreMonth,
  type ValueCheckScoreV1Response,
  type ValueCheckTarget
} from '@eatbid/contracts/api/v1/operator';

import type { Verdict } from '@/entities/auction-ledger/utils/ledger-score';
import { sumAtScale } from '@/shared/lib/decimal-sum';
import { groupDigits } from '@/shared/lib/number-format';

import { amountText } from '@/app/(workspace)/review/_utils/report-numbers';

/** 넣기 명령의 까닭 칸에 적는 글이다. 운영자가 어디서 넣었는지 기록에 남긴다. */
export const CHECK_REASON = '업체 성적 화면에서 계산';

/** 평균 낙찰 수(기대 낙찰)의 소수 자리다(계약 canonicalDecimal 6자리). */
const EXPECTED_SCALE = 6;

export interface CheckSide {
  readonly wins: number;
  /** "1,284만 원"이다. 딴 공고가 없으면 "0원"이다. */
  readonly amountText: string;
  /** "평균이라면 3.3건"의 수 "3.3"이다. */
  readonly averageText: string;
  /** 센 달 가운데 낙찰이 없던 달 수다. */
  readonly emptyMonths: number;
}

export interface CheckMonthRow {
  readonly month: string;
  /** "2026년 1월"·"2월"이다. 해가 바뀌는 달과 첫 줄만 해를 붙인다. */
  readonly label: string;
  readonly mine: { readonly wins: number; readonly amountText: string };
  /** 그달 eatbid 값을 내지 못했으면 null이다. */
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

export type FirmCheck =
  /** 확인 대상 목록을 읽지 못했다. 성적 판은 그대로 선다. */
  | { readonly kind: 'unavailable' }
  /** 관측한 사업자번호가 없거나 검증번호가 맞지 않아 넣을 수 없다. */
  | { readonly kind: 'no-number' }
  | { readonly kind: 'not-checked'; readonly businessNumber: string }
  | { readonly kind: 'waiting'; readonly startedText: string | null }
  | { readonly kind: 'failed'; readonly targetId: string; readonly businessNumber: string | null }
  /** 계산은 끝났는데 성적을 읽지 못했다. */
  | { readonly kind: 'score-unavailable' }
  /** 계산은 끝났는데 센 공고가 없다(그 업체가 지난 12달 넣은 공고가 없다). */
  | { readonly kind: 'empty'; readonly targetId: string; readonly businessNumber: string | null }
  | {
      readonly kind: 'scored';
      readonly targetId: string;
      readonly businessNumber: string | null;
      readonly card: CheckCard;
    };

/** 관측 번호가 넣기 명령을 통과할 때만 그 번호를 돌려준다. 관측 번호는 검증번호를 보지 않고 오기 때문이다. */
export function addableNumber(businessNumber: string | null): string | null {
  if (businessNumber === null) return null;
  const parsed = operatorValueCheckV1Operations.addValueCheckTarget.bodySchema.safeParse({
    businessNumber,
    reason: CHECK_REASON
  });
  return parsed.success ? businessNumber : null;
}

function kstText(instant: string): string {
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

function headlineOf(verdict: Verdict, ours: bigint, mine: bigint): string | null {
  switch (verdict.kind) {
    case 'eatbid-better': {
      const ratio = ours > mine ? ratioText(ours, mine) : null;
      return ratio === null ? null : `평균이라면 eatbid 값이 내 값의 ${ratio}를 따요`;
    }
    case 'mine-better': {
      const ratio = mine > ours ? ratioText(mine, ours) : null;
      return ratio === null ? null : `평균이라면 내 값이 eatbid 값의 ${ratio}를 따요`;
    }
    case 'similar':
      return '평균이라면 두 값이 거의 같아요';
    case 'not-yet':
      return `공고가 ${groupDigits(verdict.notices)}건이라 아직 몰라요`;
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
    headline: headlineOf(verdict, ours.expected, mine.expected),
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

export interface FirmCheckInput {
  readonly supplierPartyId: string;
  /** 업체 장부가 관측한 사업자번호(열 자리 숫자)다. */
  readonly businessNumber: string | null;
  readonly listTargets: () => Promise<{ readonly targets: readonly ValueCheckTarget[] }>;
  readonly readScore: (valueCheckTargetId: string) => Promise<ValueCheckScoreV1Response>;
}

/**
 * 확인 대상 목록에서 이 업체 줄을 찾아 상태대로 칸을 고른다. 목록·성적 읽기가 실패해도 던지지 않는다 — 이 칸은 업체 장부로 선 성적 판의
 * 덧붙임이라 판 전체를 실패로 만들지 않는다.
 */
export async function loadFirmCheck(input: FirmCheckInput): Promise<FirmCheck> {
  const listed = await input.listTargets().catch(() => null);
  if (listed === null) return { kind: 'unavailable' };
  const number = addableNumber(input.businessNumber);
  const target = listed.targets.find(
    (candidate) => candidate.firm.supplierPartyId === input.supplierPartyId
  );
  if (target === undefined)
    return number === null
      ? { kind: 'no-number' }
      : { kind: 'not-checked', businessNumber: number };
  const targetId = target.valueCheckTargetId;
  switch (target.status.kind) {
    case 'pending':
      return { kind: 'waiting', startedText: null };
    case 'computing':
      return { kind: 'waiting', startedText: kstText(target.status.startedAt) };
    case 'failed':
      return { kind: 'failed', targetId, businessNumber: number };
    case 'done': {
      const read = await input.readScore(targetId).catch(() => null);
      if (read === null) return { kind: 'score-unavailable' };
      const card = read.score.kind === 'scored' ? presentCheckCard(read.score) : null;
      return card === null
        ? { kind: 'empty', targetId, businessNumber: number }
        : { kind: 'scored', targetId, businessNumber: number, card };
    }
  }
}
