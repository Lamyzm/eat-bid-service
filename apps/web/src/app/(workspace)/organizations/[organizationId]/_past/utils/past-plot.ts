/**
 * @module 책임: 학교 지난 공고 점 그림의 좌표(가로 개찰 시각·세로 하한선 대비 %p)와 눈금·위 끝 밖 건수를 폭 하나에서 정한다. 그리는 잎은
 * 이 결과만 읽는다. 세로 위 끝은 이 학교 낙찰 점이 다 들어가는 가장 낮은 칸(`TOP_STEPS`)이라 하한선 가까이 몰린 학교는 +0.3%p로
 * 촘촘하고, 멀리 떨어진 학교도 점이 빈 판으로 사라지지 않는다. 공고 상세 지난 낙찰 그림과 같은 축 규칙이다.
 */
import { linearScale } from '@/shared/ui/plot/scale';

import { formatPercentPointDelta } from '@/shared/lib/number-format';

import {
  differenceOf,
  plotNumber
} from '@/app/(workspace)/organizations/[organizationId]/_utils/decimal';
import type {
  MonthTick,
  OwnBid,
  PastRow
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

/** 그림 틀 높이(px)다. 범례 칸은 그 위에 따로 선다(screen-system §9.6). */
export const PAST_PLOT_HEIGHT = 340;
/**
 * 세로축 위 끝(%p) 후보다. 셋으로 나눠 떨어지는 값만 두어 눈금 셋이 고르다. 마지막 칸을 넘는 공고는 점 대신 글로 센다.
 * 시안(core9)은 +0.3%p 고정이었지만 고정하지 않는다: 전국 12달 낙찰(낙찰 5건 이상 기관 6,920곳, 2026-12-12 실측)의 30%가 +0.3%p를
 * 넘고 기관 53%는 제 점의 4분의 1 넘게를 잃는다. 하한선 가까이 몰린 학교는 첫 칸(+0.3%p)이라 시안과 같은 그림이다(#994).
 */
const TOP_STEPS = [0.3, 0.6, 0.9, 1.5, 3] as const;
/** 하한미달 띠의 깊이(px)다. 낙찰 값은 하한선 아래일 수 없어 띠는 넣은 값 자리 표시라 위 끝이 바뀌어도 같은 두께다. */
const BAND_PX = 28;
const PAD = { right: 68, top: 12, bottom: 28 } as const;
/** 같은 날 개찰한 점끼리 옆으로 벌리는 간격(px)이다. 점 지름(9)보다 좁아 살짝 겹치지만 몇 개인지는 셀 수 있다. */
const SAME_DAY_SPREAD = 5;

export function pastTopPp(gaps: readonly string[]): number {
  const highest = Math.max(0, ...gaps.map(plotNumber));
  return TOP_STEPS.find((step) => highest <= step) ?? TOP_STEPS[TOP_STEPS.length - 1];
}

/**
 * 세로 위 끝을 정하는 학교 점이다 — 그림에 서는 낙찰 값과, 내 점을 그리는 사업장(`businessId`)의 내 값. 크게 보기에서 확대하면 보이는 기간 안
 * 공고만 넘겨 위 끝을 다시 정한다(점이 아래로 몰리지 않게). 전국 옅은 점은 넣지 않는다 — 바탕이 축을 끌고 가면 학교 점이 납작해진다.
 */
export function schoolTopPp(rows: readonly PastRow[], businessId: string | null): number {
  return pastTopPp(
    rows.flatMap((row) => {
      const own = businessId === null ? null : (row.own[businessId]?.gapPp ?? null);
      return [...(row.gapPp === null ? [] : [row.gapPp]), ...(own === null ? [] : [own])];
    })
  );
}

/** 그림 칸의 가로·세로 자리다. 학교 점·전국 옅은 점·품목 선이 같은 자리 셈을 쓴다. */
export interface PastGeometry {
  readonly height: number;
  readonly plotRight: number;
  readonly floorY: number;
  readonly bandBottom: number;
  readonly xOf: (at: number) => number;
  /** 하한선 위 %p를 세로 px로 옮긴다. 하한선 아래 값은 깊이와 상관없이 하한미달 띠 가운데다. */
  readonly yOf: (gap: number) => number;
  readonly levelY: (gap: number) => number;
}

export function pastGeometry(input: {
  readonly width: number;
  readonly height?: number;
  readonly from: number;
  readonly to: number;
  readonly top: number;
}): PastGeometry {
  const height = input.height ?? PAST_PLOT_HEIGHT;
  const plotRight = Math.max(1, input.width - PAD.right);
  const x = linearScale([input.from, input.to], [6, plotRight - 6]);
  const floorY = height - PAD.bottom - BAND_PX;
  const scale = linearScale([0, input.top], [floorY, PAD.top]);
  return {
    height,
    plotRight,
    floorY,
    bandBottom: floorY + BAND_PX,
    xOf: (at) => x.toPixel(at),
    // 하한선 아래 넣은 값은 깊이와 상관없이 띠 가운데에 놓는다 — 띠는 "하한미달"이라는 자리이지 눈금이 아니다.
    yOf: (gap) => (gap < 0 ? floorY + BAND_PX / 2 : scale.toPixel(gap)),
    levelY: (gap) => scale.toPixel(gap)
  };
}

export interface PastDot {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** `award`는 낙찰 값, `own`은 고른 사업장이 넣은 자리다. */
  readonly kind: 'award' | 'own';
  readonly below: boolean;
  readonly row: PastRow;
  readonly own: OwnBid | null;
}

export interface PastPlotModel {
  /** 그림 높이(px)다. */
  readonly height: number;
  readonly dots: readonly PastDot[];
  readonly ticks: readonly { readonly x: number; readonly label: string }[];
  readonly levels: readonly { readonly y: number; readonly label: string }[];
  readonly floorY: number;
  readonly bandBottom: number;
  readonly medianY: number | null;
  /** 차이 그림(`gap`)에서 공고마다 내 점과 낙찰 점을 잇는 가는 선이다. 공고별 점 그림에서는 비었다. */
  readonly pairs: readonly PastPair[];
  readonly plotRight: number;
}

export interface PastPair {
  readonly id: string;
  readonly x: number;
  readonly awardY: number;
  readonly ownY: number;
  /** 내 값 − 낙찰 값(%p) 글 `−0.012%p`다. 같은 축(하한선 위 %p)의 두 값 차라 기초금액 대비 %의 차와 같다. */
  readonly diffText: string;
}

/** 팁의 차이 문장이다. 부호 대신 `높아요`·`낮아요`로 말해 낭독기가 "플러스"로 읽지 않는다. */
export function diffSentence(diffText: string): string {
  if (/^[+−]?0\.0+%p$/.test(diffText)) return '낙찰 값과 같아요';
  const body = diffText.replace(/^[+−]/, '');
  return `낙찰 값보다 ${body} ${diffText.startsWith('−') ? '낮아요' : '높아요'}`;
}

/** 내 값 − 낙찰 값(%p) 글이다. 둘 중 하나를 모르면 null이다. */
export function ownMinusAward(row: PastRow, own: OwnBid | null): string | null {
  if (own === null || own.gapPp === null || row.gapPp === null) return null;
  return formatPercentPointDelta(differenceOf(own.gapPp, row.gapPp));
}

/** KST 하루를 가르는 값이다. 표기 날짜(`11-04`)에는 해가 없어 12달을 넘는 기간에서 다른 해의 같은 날이 묶이므로 쓰지 않는다. */
const DAY_MS = 86_400_000;
const KST_OFFSET_MS = 9 * 3_600_000;

/**
 * 같은 날 개찰한 공고들을 가운데 기준으로 옆으로 편다 — 겹친 점이 하나로 보여 공고 수를 잘못 읽지 않게. 벌림 몫은 공고마다 한 번 정해
 * 그 공고의 낙찰 점과 내 점에 같이 준다. 종류별로 따로 벌리면 내 점이 다른 공고의 낙찰 점 위에 서서 짝을 잘못 읽는다.
 */
function spreadSameDay(dots: readonly PastDot[]): PastDot[] {
  const days = new Map<number, string[]>();
  for (const dot of dots) {
    const day = Math.floor((dot.row.at + KST_OFFSET_MS) / DAY_MS);
    const auctions = days.get(day) ?? [];
    if (!auctions.includes(dot.row.auctionId)) auctions.push(dot.row.auctionId);
    days.set(day, auctions);
  }
  const offsets = new Map<string, number>();
  for (const auctions of days.values()) {
    auctions.forEach((auctionId, order) =>
      offsets.set(auctionId, (order - (auctions.length - 1) / 2) * SAME_DAY_SPREAD)
    );
  }
  return dots.map((dot) => ({ ...dot, x: dot.x + (offsets.get(dot.row.auctionId) ?? 0) }));
}

export function pastPlotModel(input: {
  readonly width: number;
  readonly from: number;
  readonly to: number;
  readonly monthTicks: readonly MonthTick[];
  readonly rows: readonly PastRow[];
  /** 넣은 자리를 그릴 사업장이다. 끄면 null이다. */
  readonly businessId: string | null;
  readonly showAwards: boolean;
  readonly medianPp: string | null;
  readonly top: number;
  /** `gap`이면 고른 사업장이 넣은 공고만 두고 내 점과 낙찰 점을 선으로 잇는다(낙찰 점 끄기는 따르지 않는다). */
  readonly view?: 'dots' | 'gap';
  /** 그림 높이(px)다. 크게 보기 판은 판의 남은 높이를 다 쓴다. 비우면 화면 안 높이다. */
  readonly height?: number;
}): PastPlotModel {
  const gapView = input.view === 'gap';
  const geometry = pastGeometry(input);
  const { height, plotRight, floorY, yOf } = geometry;
  const x = { toPixel: geometry.xOf };
  const dots: PastDot[] = [];
  for (const row of input.rows) {
    // 크게 보기에서 기간을 좁히면 범위 밖 공고는 그리지 않는다.
    if (row.at < input.from || row.at > input.to || row.gapPp === null) continue;
    const own = input.businessId === null ? undefined : row.own[input.businessId];
    if (gapView && (own?.gapPp === null || own?.gapPp === undefined)) continue;
    if (own?.gapPp !== null && own?.gapPp !== undefined) {
      const gap = plotNumber(own.gapPp);
      if (gap <= input.top)
        dots.push({
          id: `own-${row.auctionId}`,
          x: x.toPixel(row.at),
          y: yOf(gap),
          kind: 'own',
          below: gap < 0,
          row,
          own
        });
    }
    const gap = plotNumber(row.gapPp);
    if ((!input.showAwards && !gapView) || gap > input.top) continue;
    dots.push({
      id: row.auctionId,
      x: x.toPixel(row.at),
      y: yOf(gap),
      kind: 'award',
      below: false,
      row,
      own: own ?? null
    });
  }
  // 눈금 글이 서로 겹치지 않게 달 사이 폭이 좁으면 두 달마다 하나만 남긴다.
  const shown = input.monthTicks.filter((tick) => tick.at >= input.from && tick.at <= input.to);
  const spacing = shown.length > 1 ? plotRight / shown.length : plotRight;
  const step = spacing < 56 ? 2 : 1;
  const spread = spreadSameDay(dots);
  const pairs: PastPair[] = [];
  if (gapView) {
    for (const award of spread) {
      if (award.kind !== 'award') continue;
      const mine = spread.find((dot) => dot.id === `own-${award.row.auctionId}`);
      const diffText = ownMinusAward(award.row, award.own);
      if (mine === undefined || diffText === null) continue;
      // 고른 사업장이 이 공고를 땄으면(사업장별 표지 `my-win`) 차이 대신 `낙찰`이라 쓴다. 계정 전체 낙찰(`winnerMine`)로 가르면 같은 값을
      // 넣은 다른 사업장의 낙찰을 이 사업장 것으로 적는다.
      const won = award.own?.mark === 'my-win';
      pairs.push({
        id: award.row.auctionId,
        x: award.x,
        awardY: award.y,
        ownY: mine.y,
        diffText: won ? '낙찰' : diffText
      });
    }
  }
  // 글 겹침을 가르는 쪽(그림 잎)이 가로 순서로 훑으므로 가로 순으로 둔다. 행은 최근 공고부터 온다.
  pairs.sort((left, right) => left.x - right.x);
  return {
    height,
    dots: spread,
    pairs,
    ticks: shown
      .filter((_, index) => index % step === (shown.length - 1) % step)
      .map((tick) => ({ x: x.toPixel(tick.at), label: tick.label })),
    levels: [1, 2, 3].map((part) => ({
      y: geometry.levelY((input.top * part) / 3),
      label: `+${((input.top * part) / 3).toFixed(1)}%p`
    })),
    floorY,
    bandBottom: geometry.bandBottom,
    medianY: input.medianPp === null ? null : yOf(Math.min(plotNumber(input.medianPp), input.top)),
    plotRight
  };
}

/** 키보드로 옮겨 다닐 점 순서(개찰 시각 순, 같은 공고는 낙찰 점 먼저)다. */
export function keyboardOrder(dots: readonly PastDot[]): readonly PastDot[] {
  return dots.toSorted(
    (left, right) => left.x - right.x || Number(left.kind === 'own') - Number(right.kind === 'own')
  );
}
