/**
 * @module 책임: 기초금액 × 참여 업체 산점도의 좌표(가로 기초금액 로그 눈금·세로 참여 업체 수)와 눈금·열린 공고 세로선 자리를 폭 하나에서
 * 정한다. 그리는 잎은 이 결과만 읽는다.
 */
import { groupDigits } from '@/shared/lib/number-format';
import { linearScale, logScale } from '@/shared/ui/plot/scale';

import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

/** 범례를 뺀 그림 높이(px)다. 그림 위-왼쪽 범례가 비운 높이(`inset`)를 더한 것이 실제 높이다(screen-system §9.6). */
export const SCATTER_HEIGHT = 300;
const PAD = { right: 44, top: 28, bottom: 28 } as const;
/** 기초금액 눈금 후보(원)다. 1·2·5 꼴이라 로그 눈금에서 고르게 선다. */
const BASE_TICKS = [1e6, 2e6, 5e6, 1e7, 2e7, 5e7, 1e8, 2e8, 5e8, 1e9] as const;

export interface ScatterDot {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly row: PastRow;
}

export interface OpenLine {
  readonly id: string;
  readonly x: number;
  readonly baseText: string;
}

export interface ScatterModel {
  /** 범례가 비운 높이를 더한 그림 높이(px)다. */
  readonly height: number;
  readonly dots: readonly ScatterDot[];
  readonly openLines: readonly OpenLine[];
  readonly xTicks: readonly { readonly x: number; readonly label: string }[];
  readonly yTicks: readonly { readonly y: number; readonly label: string }[];
  readonly plotRight: number;
  readonly plotTop: number;
  readonly plotBottom: number;
}

/** 세로 눈금 간격이다. 큰 학교(참여 100곳 넘음)도 눈금이 다섯 줄 안팎이다. */
function stepOf(most: number): number {
  return most <= 40 ? 10 : most <= 100 ? 20 : 50;
}

export function scatterModel(input: {
  readonly width: number;
  readonly rows: readonly PastRow[];
  readonly open: readonly {
    readonly id: string;
    readonly base: number;
    readonly baseText: string;
  }[];
  /** 그림 위-왼쪽 범례가 비운 높이(px)다. 맨 위 눈금이 그만큼 내려온다. */
  readonly inset?: number;
}): ScatterModel {
  const height = SCATTER_HEIGHT + (input.inset ?? 0);
  const plotRight = Math.max(1, input.width - PAD.right);
  const plotTop = PAD.top + (input.inset ?? 0);
  const plotBottom = height - PAD.bottom;
  const shown = input.rows.filter(
    (row): row is PastRow & { readonly bidders: number } => row.bidders !== null && row.base > 0
  );
  const bases = [...shown.map((row) => row.base), ...input.open.map((line) => line.base)];
  const low = Math.min(...bases) * 0.8;
  const high = Math.max(...bases) * 1.25;
  const x = logScale([low, high], [6, plotRight - 6]);
  // 폭이 좁으면 1·10·100 자리 눈금만 남겨 글이 겹치지 않게 한다.
  const candidates = BASE_TICKS.filter((tick) => tick >= low && tick <= high);
  const ticks =
    input.width < 720
      ? candidates.filter((tick) => String(tick).startsWith('1'))
      : input.width < 1100
        ? candidates.filter((tick) => !String(tick).startsWith('2'))
        : candidates;
  const most = Math.max(10, ...shown.map((row) => row.bidders));
  const step = stepOf(most);
  const top = Math.ceil(most / step) * step;
  const y = linearScale([0, top], [plotBottom, plotTop]);
  return {
    height,
    dots: shown.map((row) => ({
      id: row.auctionId,
      x: x.toPixel(row.base),
      y: y.toPixel(row.bidders),
      row
    })),
    openLines: input.open.map((line) => ({
      id: line.id,
      x: x.toPixel(line.base),
      baseText: line.baseText
    })),
    xTicks: ticks.map((tick) => ({ x: x.toPixel(tick), label: groupDigits(tick) })),
    yTicks: Array.from({ length: top / step + 1 }, (_, index) => ({
      y: y.toPixel(index * step),
      // 축 이름 `참여 업체(곳)`을 그림 안 범례 자리에 내주고 단위는 눈금 글이 말한다(§9.6).
      label: `${index * step}곳`
    })),
    plotRight,
    plotTop,
    plotBottom
  };
}
