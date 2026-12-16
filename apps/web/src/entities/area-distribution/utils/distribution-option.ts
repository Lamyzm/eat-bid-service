/**
 * @module 책임: 분포 표시 모델과 그림 폭·색을 ECharts option 하나로 옮긴다 — 막대·하한미달 면·하한선·가운데 점선·우리 사업장 점(쌓는 자리와
 * 겹친 수)을 정한다.
 */
import type { BarSeriesOption, ScatterSeriesOption } from 'echarts/charts';
import type {
  GridComponentOption,
  MarkAreaComponentOption,
  MarkLineComponentOption
} from 'echarts/components';
import type { ComposeOption } from 'echarts/core';

import { type DistributionView, isUnderFloor, medianLabel } from './distribution-view';

export type DistributionOption = ComposeOption<
  | BarSeriesOption
  | ScatterSeriesOption
  | GridComponentOption
  | MarkAreaComponentOption
  | MarkLineComponentOption
>;

/** 캔버스 라이브러리는 CSS 변수를 못 읽어 그릴 때 테마에서 읽은 색을 받는다. 글자값 색은 테마 파일 밖에 두지 않는다. */
export interface DistributionPalette {
  readonly bar: string;
  /** 하한 위 내 점에만 쓴다 — 그림 하나에 파랑은 내 점뿐이고 하한미달 내 점은 빨강이다(사장님 결정 2026-12-16, screen-system §9.3). */
  readonly brand: string;
  readonly ink: string;
  readonly muted: string;
  readonly line: string;
  readonly panel: string;
  readonly danger: string;
  readonly dangerWeak: string;
  readonly font: string;
}

const LABEL = 13;
const TOP = 28;
const AXIS = 28;
/** 점 한 줄 높이와 쌓는 줄 수다. 같은 구간에 넷 넘게 모이면 넷째 줄에 겹쳐 그린다(시안 그대로). */
const MARK_ROW = 12;
const MARK_ROWS = 4;

/** `하한미달` 글(13px 넉 자)과 양옆 여백이 들어가는 면 폭이다. */
const UNDER_LABEL_PX = 64;

const pp = (text: string) => Number(text);

export interface StackedMark {
  /** 점 칸 가로(구간 가운데 %p)와 세로(줄) 값이다. */
  readonly x: number;
  readonly row: number;
  /** 이 점과 같은 자리에 그려지는 점 수(자기 포함)다. 넷째 줄에서 겹치면 2 이상이다. */
  readonly sharing: number;
}

/** 분포 그림 구간 폭(%p)이다. 구간이 없으면 0.01이다. */
export function binWidthOf(view: DistributionView): number {
  const first = view.bins[0];
  return first === undefined ? 0.01 : pp(first.toPp) - pp(first.fromPp);
}

/** 같은 구간의 점을 위로 쌓는다. 하한선보다 축 왼쪽 끝 아래인 점은 맨 왼쪽 구간에 모아 그린다. 넷째 줄을 넘으면 넷째 줄에 겹친다. */
export function stackMarks(view: DistributionView): StackedMark[] {
  const binWidth = binWidthOf(view);
  const min = pp(view.axis.minPp);
  const max = pp(view.axis.maxPp);
  const stacks = new Map<number, number>();
  // 칸은 서버 구간 격자(첫 구간 왼쪽 끝부터 구간 폭)로 센다 — 크게 보기에서 확대해 축 왼쪽 끝이 격자에서 벗어나도 점이 제 막대 아래 선다.
  const origin = view.bins[0] === undefined ? min : pp(view.bins[0].fromPp);
  const placed = view.marks.map((mark) => {
    // 범위 안 값은 당기지 않는다 — 끝 근처 값을 칸 반 폭만큼 당기면 옆 칸 아래로 간다. 범위 밖(하한미달 끝·오른쪽 끝)과 끝 값 자체만
    // 끝 칸에 모은다. 끝 값(`max`)을 그대로 세면 마지막 구간 다음 칸이 된다(구간은 `[from, to)`).
    const raw = pp(mark.gapPp);
    const gap = raw < min ? min + binWidth / 2 : raw >= max ? max - binWidth / 2 : raw;
    const slot = Math.floor((gap - origin) / binWidth);
    const row = Math.min(MARK_ROWS - 1, stacks.get(slot) ?? 0);
    stacks.set(slot, row + 1);
    return { x: origin + (slot + 0.5) * binWidth, row, key: `${slot}|${row}` };
  });
  const counts = new Map<string, number>();
  for (const mark of placed) counts.set(mark.key, (counts.get(mark.key) ?? 0) + 1);
  return placed.map(({ x, row, key }) => ({ x, row, sharing: counts.get(key) ?? 1 }));
}

export function distributionOption(
  view: DistributionView,
  widthPx: number,
  palette: DistributionPalette
): DistributionOption {
  const min = pp(view.axis.minPp);
  const max = pp(view.axis.maxPp);
  const binWidth = binWidthOf(view);
  const barPx = Math.max(1, (widthPx * binWidth) / (max - min) - 3);
  const plotPx = Math.max(1, widthPx - 8);
  const overflow = ((max - min) * barPx) / 2 / Math.max(1, plotPx - barPx);
  const stacked = stackMarks(view);
  // 점 칸은 실제로 쌓인 줄 수만큼만 높다. 점이 없으면 0이라 눈금 글이 막대 바로 아래 온다.
  const rows = stacked.reduce((most, mark) => Math.max(most, mark.row + 1), 0);
  const marksHeight = rows === 0 ? 0 : 8 + MARK_ROW * rows;
  const ticks = view.axis.ticksPp.map(pp);
  const text = { fontFamily: palette.font, fontSize: LABEL, fontWeight: 600 } as const;
  const xAxis = {
    type: 'value' as const,
    min,
    max,
    axisLine: { show: false },
    splitLine: { show: false },
    axisTick: { show: false }
  };
  return {
    animation: false,
    textStyle: { fontFamily: palette.font },
    grid: [
      { left: 4, right: 4, top: TOP, bottom: AXIS + marksHeight },
      { left: 4, right: 4, bottom: AXIS, height: marksHeight }
    ],
    xAxis: [
      {
        ...xAxis,
        gridIndex: 0,
        axisLabel: { show: false },
        axisLine: { show: true, onZero: false, lineStyle: { color: palette.line } }
      },
      {
        ...xAxis,
        // 값 축에 막대가 있으면 ECharts가 막대가 넘치지 않게 그 축의 범위를 양쪽으로 반 막대만큼 넓힌다. 점·눈금 축(아래 칸)에는 막대가
        // 없어 두 축의 0이 어긋났다(눈금 `0`이 하한선보다 반 막대 왼쪽, #928 리뷰). 같은 만큼 넓힌 범위를 아래 칸에 직접 준다.
        min: min - overflow,
        max: max + overflow,
        gridIndex: 1,
        // 눈금 글은 점 줄 아래 맨 밑에 둔다. 점이 없으면 점 칸 높이가 0이라 막대 바로 아래에 온다.
        axisLabel: {
          customValues: ticks,
          alignMaxLabel: 'right',
          fontFamily: palette.font,
          fontSize: LABEL,
          fontWeight: 500,
          color: palette.muted,
          // 하한선 자리 `0`만 빨강 굵게 둔다(시안). 축 글은 그림 장식이고 뜻은 하한선 이름표와 숨은 요약이 말한다.
          rich: {
            floor: { color: palette.danger, fontWeight: 600, fontSize: LABEL, align: 'center' }
          },
          formatter: (value: number) =>
            value === 0 ? '{floor|0}' : `${value > 0 ? '+' : ''}${value}%p`
        }
      }
    ],
    yAxis: [
      { type: 'value', gridIndex: 0, show: false, min: 0 },
      {
        type: 'value',
        gridIndex: 1,
        show: false,
        min: -0.5,
        max: Math.max(rows, 1) - 0.5,
        inverse: true
      }
    ],
    series: [
      {
        type: 'bar',
        xAxisIndex: 0,
        yAxisIndex: 0,
        barWidth: barPx,
        // 짚기·강조는 훅이 zr 사건과 dispatchAction 하나로만 한다. ECharts가 스스로 hover 강조를 풀면 팁은 떠 있는데 막대가 흐려진다.
        silent: true,
        itemStyle: { color: palette.bar, borderRadius: [2, 2, 0, 0] },
        emphasis: { itemStyle: { color: palette.ink } },
        data: view.bins.map((bin) => [(pp(bin.fromPp) + pp(bin.toPp)) / 2, bin.count]),
        markArea: {
          silent: true,
          itemStyle: { color: palette.dangerWeak },
          // 면이 이름표보다 좁으면(400 폭) 글이 하한선을 덮어 이름표를 뺀다. 면의 뜻은 하한선 이름표와 숨은 요약이 말한다.
          label: {
            ...text,
            show: (widthPx * -min) / (max - min) >= UNDER_LABEL_PX,
            color: palette.danger,
            position: 'insideBottomLeft',
            distance: 6
          },
          // 크게 보기에서 확대해 하한선이 범위 밖이면 면을 두지 않는다 — 거꾸로 된 면이 그림을 덮는다.
          data: min < 0 ? [[{ xAxis: min, name: '하한미달' }, { xAxis: Math.min(0, max) }]] : []
        },
        markLine: {
          silent: true,
          symbol: 'none',
          label: { ...text },
          data: [
            // 확대해 하한선·가운데가 범위 밖이면 선을 가장자리에 그리지 않는다.
            ...(min <= 0 && max >= 0
              ? [
                  {
                    xAxis: 0,
                    name: '하한선',
                    lineStyle: { color: palette.danger, width: 1.5, type: 'solid' as const },
                    // 하한선 이름표는 선 왼쪽, 가운데 이름표는 선 오른쪽에 둔다 — 두 선이 가까워도 글이 겹치지 않는다.
                    label: {
                      formatter: '{b}',
                      color: palette.danger,
                      position: 'end' as const,
                      align: 'right' as const
                    }
                  }
                ]
              : []),
            ...(view.medianPp === null || pp(view.medianPp) < min || pp(view.medianPp) > max
              ? []
              : [
                  {
                    xAxis: pp(view.medianPp),
                    name: medianLabel(view.medianPp),
                    lineStyle: { color: palette.ink, width: 1.5, type: [4, 4] as number[] },
                    // 값은 그림 위 범례 `낙찰 값 가운데` 줄이 말한다. 선 이름표로 같은 값을 다시 적지 않는다.
                    label: { show: false }
                  }
                ])
          ]
        }
      },
      {
        type: 'scatter',
        xAxisIndex: 1,
        yAxisIndex: 1,
        silent: true,
        symbolSize: 9,
        itemStyle: { color: palette.brand, borderColor: palette.panel, borderWidth: 1.5 },
        // 짚은 점은 커지고 테두리가 진해진다. 팁은 훅이 띄운다(ECharts 팁은 쓰지 않는다 — 다른 그림과 같은 부품판 팁).
        emphasis: { scale: 1.6, itemStyle: { borderColor: palette.ink, borderWidth: 2 } },
        data: stacked.map((mark, index) => {
          const source = view.marks[index];
          return {
            value: [mark.x, mark.row],
            itemStyle: {
              color: source !== undefined && isUnderFloor(source) ? palette.danger : palette.brand
            }
          };
        })
      }
    ]
  };
}
