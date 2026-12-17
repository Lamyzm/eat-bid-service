/**
 * @module 책임: 다시 계산한 성적의 모델별 응답을 성적 판의 표시 꼴(표지·한 문장, 실제와 모델마다 한 줄, 이번 달 선정 근거, 달별 표와 합계,
 * 운영자 사실)로 바꾼다(#444, #1041). 표지와 선정은 서버가 한 번 내린 답을 옮길 뿐이고, 여기서는 세는 범위와 표시 꼴만 정한다.
 *
 * 모델 줄은 그 모델이 값을 낸 달만 더한다. 넣은 달 가운데 일부만 셌으면 같은 달의 실제 낙찰을 함께 낸다 — 실제 줄은 넣은 달을 모두
 * 세므로 그대로 견주면 다른 공고를 세게 된다.
 */
import { Temporal } from '@eatbid/domain';

import type {
  ValueCheckModelMonth,
  ValueCheckModelScore,
  ValueCheckScoreV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { Verdict } from '@/entities/auction-ledger/utils/ledger-score';
import { sumAtScale } from '@/shared/lib/decimal-sum';
import { groupDigits } from '@/shared/lib/number-format';

import { amountText } from '@/app/(workspace)/review/_utils/report-numbers';

import { headlineOf, SALES_TEXT, verdictOf } from './present-check-verdict';

/** 평균 낙찰 수(기대 낙찰)의 소수 자리다(계약 canonicalDecimal 6자리). */
const EXPECTED_SCALE = 6;

/** 모델 이름과 한 줄 설명이다. 원천은 값 모델 장부(`docs/architecture/value-model-registry.md`)다. 모르는 id는 id를 대문자로 쓴다. */
const MODEL_WORDS: Readonly<Record<string, { readonly kind: string; readonly desc: string }>> = {
  k2: { kind: '신경망', desc: '전국 공고로 학습한 신경망이 공고마다 계산한 투찰가' },
  v6: { kind: '계산식', desc: '기초금액과 참여 수가 비슷한 공고끼리 묶어 계산한 투찰가' },
  b0: { kind: '계산식', desc: '최근 3개월 입찰한 공고로 그달에 하나 계산한 투찰가' }
};

export interface CheckTally {
  readonly wins: number;
  /** "1,284만 원"이다. 딴 공고가 없으면 "0원"이다. */
  readonly amountText: string;
}

export interface CheckModelLine extends CheckTally {
  readonly modelId: string;
  readonly name: string;
  readonly kind: string | null;
  readonly desc: string | null;
  readonly selected: boolean;
  /** 넣은 달 가운데 일부만 셌을 때의 표본이다. 다 셌으면 null이다. */
  readonly partial: null | {
    readonly countedMonths: number;
    readonly sameActual: CheckTally;
  };
}

export type CheckCell =
  | ({ readonly state: 'value'; readonly modelId: string } & CheckTally)
  | {
      readonly state: 'none';
      readonly modelId: string;
      readonly label: '자료 없음' | '모형 없음';
      readonly reason: string;
    };

export interface CheckMonthRow {
  readonly month: string;
  /** "2026년 1월"·"2월"이다. 해가 바뀌는 달과 첫 줄만 해를 붙인다. */
  readonly label: string;
  readonly auctions: number;
  readonly actual: CheckTally;
  /** 그달 넣은 공고가 없으면 모델 칸 대신 한 줄 이유를 쓴다. */
  readonly cells: readonly CheckCell[] | null;
}

export interface CheckCard {
  readonly verdict: Verdict;
  /** 표지 아래 한 문장이다. 배수와 표지 방향이 어긋나면 문장을 두지 않는다. */
  readonly headline: string | null;
  /** "2025년 12월~2026년 11월"이다. */
  readonly periodText: string;
  readonly auctions: number;
  /** 공고를 넣은 달 수다. */
  readonly placedMonths: number;
  readonly actual: CheckTally;
  readonly models: readonly CheckModelLine[];
  /** "12월 선정 K2 · 지난 6달(2026년 6~11월) 다시 맞춰 본 낙찰 K2 9건 · V6 8건 · B0 5건"을 이루는 조각이다. */
  readonly selection: {
    readonly monthText: string;
    readonly name: string;
    readonly windowText: string;
    readonly windowWinsText: string;
    readonly fewRecords: boolean;
  };
  readonly months: readonly CheckMonthRow[];
  /** 운영자 칸의 사실이다. 업체에 보여 줄 때 빠진다. */
  readonly facts: {
    readonly computedText: string;
    readonly calculationVersion: string;
    readonly ruleVersion: string;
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

function rangeText(from: string, to: string): string {
  if (from === to) return yearMonthText(from);
  const [fromYear, fromMonth] = from.split('-');
  const [toYear, toMonth] = to.split('-');
  return fromYear === toYear
    ? `${fromYear}년 ${Number(fromMonth)}~${Number(toMonth)}월`
    : `${yearMonthText(from)}~${yearMonthText(to)}`;
}

function modelName(modelId: string): string {
  return modelId.toUpperCase();
}

type Figures = {
  readonly replayWins: number;
  readonly replayAmount: { readonly amount: string };
  readonly expectedWins: string;
};

function tally(figures: readonly Figures[]): CheckTally {
  return {
    wins: figures.reduce((sum, figure) => sum + figure.replayWins, 0),
    amountText: amountText(figures.map((figure) => figure.replayAmount.amount)) ?? '0원'
  };
}

function expected(figures: readonly Figures[]): bigint {
  return sumAtScale(
    figures.map((figure) => figure.expectedWins),
    EXPECTED_SCALE
  );
}

const NONE_WORDS = {
  'below-memory-minimum': { label: '자료 없음', reason: '직전 3개월 입찰 공고가 적어요' },
  'no-model': { label: '모형 없음', reason: '이 달 계산에 쓸 모형이 아직 없어요' }
} as const;

function cellOf(cell: ValueCheckModelMonth['models'][number]): CheckCell {
  if (cell.state === 'none')
    return { state: 'none', modelId: cell.modelId, ...NONE_WORDS[cell.reason] };
  return { state: 'value', modelId: cell.modelId, ...tally([cell]) };
}

/** 응답에 나온 차례(등록부 차례)대로 모델 id를 모은다. 달마다 줄이 빠질 수 있어 모든 달을 훑는다. */
function modelIds(months: readonly ValueCheckModelMonth[]): readonly string[] {
  const ids: string[] = [];
  for (const month of months)
    for (const cell of month.models) if (!ids.includes(cell.modelId)) ids.push(cell.modelId);
  return ids;
}

function valueOf(month: ValueCheckModelMonth, modelId: string) {
  const cell = month.models.find((candidate) => candidate.modelId === modelId);
  return cell?.state === 'value' ? cell : null;
}

function lineOf(
  modelId: string,
  placed: readonly ValueCheckModelMonth[],
  selected: string
): CheckModelLine {
  const counted = placed.flatMap((month) => {
    const value = valueOf(month, modelId);
    return value === null ? [] : [{ month, value }];
  });
  const words = MODEL_WORDS[modelId];
  return {
    modelId,
    name: modelName(modelId),
    kind: words?.kind ?? null,
    desc: words?.desc ?? null,
    selected: modelId === selected,
    ...tally(counted.map((entry) => entry.value)),
    partial:
      counted.length < placed.length
        ? {
            countedMonths: counted.length,
            sameActual: tally(counted.map((entry) => entry.month.actual))
          }
        : null
  };
}

export function presentCheckCard(
  score: Extract<ValueCheckScoreV1Response['score'], { kind: 'scored' }>,
  models: ValueCheckModelScore
): CheckCard | null {
  const placed = models.months.filter((month) => month.auctionCount > 0);
  const ids = modelIds(models.months);
  const lines = ids.map((modelId) => lineOf(modelId, placed, models.selection.modelId));
  if (placed.length === 0 || lines.every((line) => line.partial?.countedMonths === 0)) return null;
  const { selection } = models;
  const selectedName = modelName(selection.modelId);
  const compared = placed.flatMap((month) => {
    const value = valueOf(month, selection.modelId);
    return value === null ? [] : [{ month, value }];
  });
  const verdict = verdictOf(models.verdict);
  const first = models.months[0];
  const last = models.months.at(-1);
  const multiplier = models.salesReadiness.multiplier;
  return {
    verdict,
    headline: headlineOf(
      verdict,
      models.verdict.months,
      selectedName,
      expected(compared.map((entry) => entry.value)),
      expected(compared.map((entry) => entry.month.actual))
    ),
    periodText: first === undefined || last === undefined ? '' : rangeText(first.month, last.month),
    auctions: models.months.reduce((sum, month) => sum + month.auctionCount, 0),
    placedMonths: placed.length,
    actual: tally(placed.map((month) => month.actual)),
    models: lines,
    selection: {
      monthText: `${Number(selection.month.split('-')[1])}월`,
      name: selectedName,
      windowText: rangeText(selection.windowFrom, selection.windowTo),
      windowWinsText: selection.windowWins
        .map((entry) =>
          entry.replayWins === null
            ? `${modelName(entry.modelId)} 자료 없음`
            : `${modelName(entry.modelId)} ${groupDigits(entry.replayWins)}건`
        )
        .join(', '),
      fewRecords: selection.reason === 'few-records'
    },
    months: models.months.map((month, index) => ({
      month: month.month,
      label: monthLabel(month.month, index),
      auctions: month.auctionCount,
      actual: tally([month.actual]),
      cells:
        month.auctionCount === 0
          ? null
          : ids.map((modelId) => {
              const cell = month.models.find((candidate) => candidate.modelId === modelId);
              return cell === undefined
                ? {
                    state: 'none',
                    modelId,
                    label: '자료 없음',
                    reason: '이 달은 계산하지 않았어요'
                  }
                : cellOf(cell);
            })
    })),
    facts: {
      computedText: kstText(score.computedAt),
      calculationVersion: score.calculationVersion,
      ruleVersion: selection.ruleVersion,
      salesText: SALES_TEXT[models.salesReadiness.readiness],
      multiplierText: multiplier === null ? null : `${multiplier}배`
    }
  };
}
