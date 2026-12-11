/**
 * @module 책임: 공고 장부 줄을 투찰률 그래프 한 장의 표시 모델(점·하한선·평균 선·라벨·달 칸·범례)로 바꾼다. 학교(공고 하나 = 점 하나)와
 * 심화 분석(달 평균 선 + 넣은 공고 점) 두 쓰임이 같은 축·같은 색 뜻·같은 하한미달 라벨 규칙을 쓰게 한다.
 *
 * 그리는 일은 하지 않는다. 화면은 여기서 나온 좌표와 글만 옮긴다.
 */
import type { Temporal } from '@eatbid/domain';

import { planFloorLabels, type PlacedLabel } from './floor-labels';
import { legendItems, type LegendItem } from './rate-legend';
import {
  averageLine,
  endLabels,
  floorBands,
  type AverageLine,
  type Band,
  type EndLabel
} from './rate-lines';
import { noticeMarks, type Dot, type FloorMark, type RateChartForm } from './rate-marks';
import { hasMine, rateMonths, rateTotals, type RateMonth, type RateTotals } from './rate-months';
import {
  CHART_WIDTH,
  LEFT_GUTTER,
  monthColumns,
  yScale,
  type MonthColumn,
  type YScale
} from './rate-scale';
import { describeMonth, monthRows, type MonthRow } from './rate-text';
import {
  belowFloorDepth,
  belowFloorText,
  isFarFromFloor,
  milliOf,
  type Milli,
  type RateNotice
} from './rate-values';

export type { Dot, FloorMark, RateChartForm } from './rate-marks';
export type { AverageLine, Band, EndLabel, Segment } from './rate-lines';

export type RateChartInput = {
  /** `notice-points`: 공고 하나 = 점 하나(학교). `month-averages`: 달 평균 선 + 넣은 공고 점 + 하한선 범위 띠(심화 분석). */
  readonly form: RateChartForm;
  /** 보이는 창의 달이다. 빈 달도 칸이 있어야 하므로 화면이 창을 정해 넘긴다. */
  readonly months: readonly Temporal.PlainYearMonth[];
  readonly notices: readonly RateNotice[];
  /** 고른 사업장의 기록이 시작된 달이다. 그 전 달은 내 칸을 `–`로 둔다. 창 전체가 기록 안이면 null이다. */
  readonly recordStart: Temporal.PlainYearMonth | null;
  /** 달 칸 맨 아래 줄 이름이다(심화 분석은 `지역 공고`). */
  readonly noticeRowLabel: string;
};

export type FloorLabel = PlacedLabel & {
  readonly pointY: number;
  readonly pointR: number;
  readonly labelY: number;
};

export type RateChartView = {
  readonly form: RateChartForm;
  readonly width: number;
  readonly height: number;
  readonly scale: YScale;
  readonly plotRight: number;
  readonly baseline: number;
  readonly rowHeight: number;
  readonly columns: readonly (MonthColumn & { readonly title: string })[];
  readonly rows: readonly MonthRow[];
  readonly rowsTop: number;
  readonly dots: readonly Dot[];
  readonly floorMarks: readonly FloorMark[];
  readonly bands: readonly Band[];
  readonly lines: readonly AverageLine[];
  readonly endLabels: readonly EndLabel[];
  readonly floorLabels: readonly FloorLabel[];
  readonly legend: readonly LegendItem[];
  readonly totals: RateTotals;
  readonly months: readonly RateMonth[];
  readonly showMine: boolean;
  readonly summary: string;
};

const PLOT_TOP = 12;
const PLOT_HEIGHT = { 'notice-points': 170, 'month-averages': 250 } as const;
const RIGHT_GUTTER = { 'notice-points': 8, 'month-averages': 150 } as const;
const LABEL_BAND = 34;
const MONTH_HEAD = 30;
const ROW_HEIGHT = 22;
const YEAR_ROW = 22;

/**
 * 세로축을 정하는 값이다. 동떨어진 내 값(`isFarFromFloor`)은 넣지 않는다 — 9%대 값 하나가 축을 8~96%로 늘려 하한 둘레가 한 줄로
 * 눌렸다(#788). 그 점은 `noticeMarks`가 축 가장자리에 세모로 놓고 범례가 개수를 말한다.
 */
function plottedValues(input: RateChartInput, months: readonly RateMonth[]): Milli[] {
  const values = input.notices.flatMap((notice) => {
    const own = notice.mine === null || isFarFromFloor(notice) ? [] : [milliOf(notice.mine)];
    if (input.form === 'month-averages') return own;
    return [
      milliOf(notice.floor),
      ...own,
      ...(notice.winning === null ? [] : [milliOf(notice.winning)])
    ];
  });
  if (input.form === 'month-averages') {
    for (const month of months) {
      if (month.floor !== null) values.push(month.floor.low, month.floor.high);
      if (month.winningAverage !== null) values.push(month.winningAverage);
    }
  }
  return values;
}

export function presentRateChart(input: RateChartInput): RateChartView {
  const { form } = input;
  const months = rateMonths(input.months, input.notices, input.recordStart);
  const totals = rateTotals(months);
  const showMine = hasMine(months);
  const plotRight = CHART_WIDTH - RIGHT_GUTTER[form];
  const columns = monthColumns(input.months, plotRight);
  const scale = yScale(plottedValues(input, months), PLOT_TOP, PLOT_TOP + PLOT_HEIGHT[form]);

  const marks = months.map((month, index) => noticeMarks(form, columns[index]!, month, scale));
  const dots = marks.flatMap((mark) => mark.dots);
  const bands = form === 'month-averages' ? floorBands(columns, months, scale) : [];
  const lines =
    form === 'month-averages'
      ? (['floor', 'mine', 'winning'] as const)
          .map((key) => averageLine(key, columns, months, scale))
          .filter((line) => line.markers.length > 0)
      : [];

  const belowNotices = months.flatMap((month, index) =>
    month.notices.flatMap((notice) => {
      const depth = belowFloorDepth(notice);
      const dot = dots.find((candidate) => candidate.key === `${notice.id}-mine`);
      // 축 밖 점은 라벨·가장 낮은 값에서 뺀다. 가장자리 세모의 툴팁과 값 표가 그 값을 그대로 말한다.
      return depth === null || dot === undefined || dot.edge !== null
        ? []
        : [{ notice, depth, dot, column: columns[index]! }];
    })
  );
  const plan = planFloorLabels(
    belowNotices.map(({ notice, depth, dot }) => ({
      key: notice.id,
      x: dot.x,
      text: belowFloorText(depth)
    })),
    { left: LEFT_GUTTER, right: plotRight }
  );
  const labelled = plan.kind === 'points' && plan.labels.length > 0;
  const baseline = scale.bottom + (labelled ? LABEL_BAND : 0);
  const floorLabels: FloorLabel[] =
    plan.kind === 'points'
      ? plan.labels.map((label) => ({
          ...label,
          pointY: belowNotices.find((entry) => entry.notice.id === label.key)!.dot.y,
          pointR: belowNotices.find((entry) => entry.notice.id === label.key)!.dot.r,
          labelY: scale.bottom + 22
        }))
      : [];
  const deepest = belowNotices.reduce<Milli | null>(
    (max, entry) => (max === null || entry.depth > max ? entry.depth : max),
    null
  );

  const rows = monthRows(months, showMine, input.noticeRowLabel);
  const rowsTop = baseline + MONTH_HEAD;
  const hasYears = columns.some((column) => column.yearLabel !== null);
  const height = rowsTop + rows.length * ROW_HEIGHT + (hasYears ? YEAR_ROW : 4);

  return {
    form,
    width: CHART_WIDTH,
    height,
    scale,
    plotRight,
    baseline,
    rowHeight: ROW_HEIGHT,
    columns: columns.map((column, index) => ({
      ...column,
      title: describeMonth(form, months[index]!, showMine)
    })),
    rows,
    rowsTop,
    dots: [
      ...dots.filter((dot) => dot.tone !== 'below'),
      ...dots.filter((dot) => dot.tone === 'below')
    ],
    floorMarks: marks.flatMap((mark) => mark.floorMarks),
    bands,
    lines,
    endLabels: endLabels(lines, bands, scale),
    floorLabels,
    legend: legendItems({
      form,
      winning:
        dots.filter((dot) => dot.tone === 'winning').length +
        dots.filter((dot) => dot.tone === 'mine-won').length,
      mine: dots.filter((dot) => dot.tone !== 'winning' && dot.tone !== 'submitted').length,
      mineWon: dots.filter((dot) => dot.tone === 'mine-won').length,
      submitted: dots.filter((dot) => dot.tone !== 'winning').length,
      // 하한미달 수는 축 밖 점도 센다(머리·달 칸과 같은 수). 축 밖 점은 가장 낮은 값에서만 빠진다.
      below: dots.filter((dot) => dot.tone === 'below').length,
      hasFloorMarks: form === 'notice-points' && input.notices.length > 0,
      foldedDeepest: plan.kind === 'legend' ? deepest : null,
      edgeLow: {
        count: dots.filter((dot) => dot.edge === 'low').length,
        text: scale.ticks[0]!.text
      },
      edgeHigh: {
        count: dots.filter((dot) => dot.edge === 'high').length,
        text: scale.ticks.at(-1)!.text
      }
    }),
    totals,
    months,
    showMine,
    summary: summaryText(
      input.months.length,
      totals,
      showMine,
      dots.filter((dot) => dot.edge !== null).length
    )
  };
}

function summaryText(
  monthCount: number,
  totals: RateTotals,
  showMine: boolean,
  offAxis: number
): string {
  const head = `${monthCount}달 투찰률 그래프, 공고 ${totals.noticeCount}건`;
  if (!showMine) return `${head}. 값은 아래 값 표에 있어요.`;
  const edge = offAxis > 0 ? `, 그래프 밖 ${offAxis}점` : '';
  return `${head}, 넣은 공고 ${totals.submitted ?? 0}건, 하한미달 ${totals.belowFloor ?? 0}건${edge}. 값은 아래 값 표에 있어요.`;
}
