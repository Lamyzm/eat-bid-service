/**
 * @module 책임: 크게 보기 판에서 고른 품목의 달별 낙찰 값 가운데 선 — 그릴 품목(앞 셋), 범례 줄과 짚은 달의 값, 낭독기 요약 — 을 서버가 센 달별
 * 가운데에서 낸다. 화면은 가운데를 다시 세지 않는다(screen-system §9.5).
 */
import type { NationalAwardPointsV1Response } from '@eatbid/contracts/api/v1/analysis';

import { kstMonthTextOf } from '@/shared/lib/instant-clock';
import { formatPercentPointDelta } from '@/shared/lib/number-format';
import { PLOT_SERIES_LINES, type PlotLegendEntry } from '@/shared/ui/plot/plot-legend-layout';

import type { NationalItemToken } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-search';
import { itemLabel, itemTokenOf, orderedItems } from './national-filter';

/** 한 그림에 그리는 품목 선의 수다. 회색 명도·점선 꼴로 가를 수 있는 것이 셋이라(`PLOT_SERIES_LINES`) 넷째부터는 선을 그리지 않는다. */
export const MAX_TREND_LINES = 3;

/** 넷 이상 골랐을 때 거름 판 품목 칸 아래에 두는 말이다. 선은 고른 순서가 아니라 판 목록 순서(`orderedItems`)로 앞 셋이다. */
export const TREND_LIMIT_NOTE = `선은 목록 순서대로 품목 ${MAX_TREND_LINES}개까지 그려요`;

export interface TrendLine {
  readonly token: NationalItemToken;
  /** 칸 이름(`육류`·`품목 제한 없는 공고`)이다. 숨은 요약이 쓴다. */
  readonly label: string;
  /**
   * 범례 줄 이름이다. 제한 없는 공고도 `품목`을 빼지 않는다 — `제한 없는 공고`는 eaT에서 참가지역 제한이 없다는 뜻으로 들린다(소리 내 읽기
   * 3회차). 넓은 판에서 줄 셋이 한 줄을 넘으면 범례 칸이 잡아 둔 둘째 줄로 꺾인다(`TREND_LEGEND_HEIGHT`).
   */
  readonly shortLabel: string;
  /** 달마다 `{ KST 달 글, 가운데(%p 글), 건수 }`다. 달 순이다. */
  readonly months: readonly {
    readonly month: string;
    readonly medianPp: string;
    readonly count: number;
  }[];
}

/**
 * 고른 품목의 달별 가운데 선이다. 앞 셋만 낸다. 품목을 고르지 않았거나 달별 값이 없으면 선이 없다. 가운데는 서버가 센 값 그대로다(§9.5) —
 * 건수가 적은 달을 빼거나 메우지 않고, 그 달의 건수만 함께 넘겨 그리는 쪽이 옅게 그린다.
 */
export function trendLines(
  response: Pick<NationalAwardPointsV1Response, 'monthly'> | null,
  tokens: readonly NationalItemToken[]
): readonly TrendLine[] {
  const ordered = orderedItems(tokens);
  if (response === null || response.monthly === null || ordered.length === 0) return [];
  const monthly = response.monthly;
  return ordered.slice(0, MAX_TREND_LINES).map((token) => ({
    token,
    label: itemLabel(token),
    shortLabel: itemLabel(token),
    months: monthly
      .filter((row) => itemTokenOf(row.item) === token)
      .map((row) => ({
        month: row.month,
        medianPp: row.medianAboveFloorPp.value,
        count: row.count
      }))
      .toSorted((a, b) => a.month.localeCompare(b.month))
  }));
}

/** 짚지 않았거나 짚은 달에 그 품목 낙찰이 없을 때의 값이다. */
const NO_PICK = '–';

/**
 * 품목 선의 범례 줄이다. 이름은 학교 줄(`낙찰 값 가운데`)과 같은 꼴에 `전국`을 앞에 붙인다(`전국 육류 낙찰 값 가운데`) — 학교 줄 바로 아래라
 * 붙이지 않으면 "이 학교의 육류"로 읽힌다(디자인 리뷰 2회차). 값은 짚은 공고가 열린 달의 그 품목 가운데(%p)다.
 * 짚지 않았으면 `–`다 — 범례 값 자리에 건수를 두면 `가운데 136건`으로 읽힌다(#1044 리뷰). 품목 건수는 거름 판 칸에만 둔다.
 */
export function trendLegendRows(
  lines: readonly TrendLine[],
  pickedAt: number | null
): readonly PlotLegendEntry[] {
  const month = pickedAt === null ? null : kstMonthTextOf(pickedAt);
  return lines.map((line, index) => {
    const picked = month === null ? undefined : line.months.find((row) => row.month === month);
    return {
      id: `trend-${line.token}`,
      swatch: (PLOT_SERIES_LINES[index] ?? PLOT_SERIES_LINES[0]).swatch,
      name: `전국 ${line.shortLabel} 낙찰 값 가운데`,
      value: picked === undefined ? NO_PICK : formatPercentPointDelta(picked.medianPp)
    };
  });
}

/** 가운데가 하한선과 어떻게 놓이는지 한 마디다. 부호 대신 `높아요`·`낮아요`로 말해 낭독기가 "플러스"로 읽지 않는다. */
function aboveFloorSentence(medianPp: string): string {
  const text = formatPercentPointDelta(medianPp);
  if (!/[1-9]/.test(text)) return '하한선과 같아요';
  const body = text.replace(/^[+−]/, '');
  return `하한선보다 ${body} ${text.startsWith('−') ? '낮아요' : '높아요'}`;
}

/**
 * 그림 아래 숨은 요약이다. 선은 낭독기로 닿지 않으므로 고른 품목마다 마지막 달의 가운데를 한 문장으로 읽어 준다(`마지막 달인 11월 전국 육류
 * 낙찰 값 가운데는 하한선보다 0.230%p 높아요.`). `마지막 달 가운데`는 '달 중순'으로 들려 쓰지 않는다. 선이 없으면 빈 글이다.
 */
export function trendSummary(lines: readonly TrendLine[]): string {
  const sentences = lines.flatMap((line) => {
    const last = line.months.at(-1);
    if (last === undefined) return [];
    const month = Number(last.month.slice(5));
    return [
      `마지막 달인 ${month}월 전국 ${line.label} 낙찰 값 가운데는 ${aboveFloorSentence(last.medianPp)}.`
    ];
  });
  return sentences.length === 0
    ? ''
    : ['전국 품목별 낙찰 값 가운데 선을 그렸어요.', ...sentences].join(' ');
}
