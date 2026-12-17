/**
 * @module 책임: 지역 낙찰 점 그림의 좌표(가로 개찰 시각·세로 하한선 대비 %p)·눈금·세로 위 끝·위 끝 밖 건수를 폭 하나에서 정한다. 그리는
 * 잎은 이 결과만 읽는다. 축 규칙(위 끝 칸·하한미달 띠·같은 날 벌림)은 학교·공고 상세의 지난 낙찰 점 그림과 같다 — 같은 화면 문법이 세
 * 화면에서 같은 모양으로 읽히게(screen-system §9.6).
 *
 * %p 값은 계약의 십진 글로 받고 좌표로 옮길 때만 Number로 바꾼다(AGENTS 15). 가운데 값은 서버가 센 것만 받는다 — 화면이 percentile을
 * 다시 세지 않는다(screen-system §9.5).
 */
import { instantMilliseconds, kstMonthMiddleMilliseconds } from '@/shared/lib/instant-clock';
import { linearScale } from '@/shared/ui/plot/scale';

/** 그림 틀 높이(px)다. 범례 칸은 그 위에 따로 선다. */
export const AWARD_PLOT_HEIGHT = 340;
/** 세로 위 끝(%p) 후보다. 셋으로 나눠 떨어지는 값만 두어 눈금 셋이 고르다(학교 그림 `TOP_STEPS`와 같다, #994). */
const TOP_STEPS = [0.3, 0.6, 0.9, 1.5, 3] as const;
/** 하한미달 띠의 깊이(px)다. 낙찰 값은 하한선 아래일 수 없어 띠는 내 넣은 값의 자리 표시다. */
const BAND_PX = 28;
const PAD = { right: 68, top: 12, bottom: 28 } as const;
/** 같은 날 개찰한 점끼리 옆으로 벌리는 간격(px)이다. 점 지름보다 좁아 살짝 겹치지만 몇 개인지는 셀 수 있다. */
const SAME_DAY_SPREAD = 4;
const DAY_MS = 86_400_000;
const KST_OFFSET_MS = 9 * 3_600_000;

/** 낙찰 공고 하나(그림 점)다. */
export interface AwardDotSource {
  readonly auctionId: string;
  readonly at: number;
  /** 하한선 위 %p 십진 글이다. */
  readonly gapPp: string;
  readonly dateText: string;
  readonly gapText: string;
  readonly schoolName: string;
}

/** 내 사업장이 넣은 공고 하나다. 하한선 차를 모르는 투찰은 표시 모델이 미리 뺀다. */
export interface MyBidSource {
  readonly key: string;
  readonly businessId: string;
  readonly businessName: string;
  readonly at: number;
  readonly gapPp: string;
  readonly dateText: string;
  readonly gapText: string;
  readonly won: boolean;
}

export interface MonthTick {
  readonly at: number;
  readonly label: string;
}

export interface AwardAxis {
  readonly from: number;
  readonly to: number;
  readonly ticks: readonly MonthTick[];
}

const num = (text: string) => Number(text);

/** 위 끝이 담을 점의 몫이다. 한 지역은 공고가 수백 건이라 멀리 떨어진 몇 건에 맞추면 하한선 바로 위에 몰린 점이 납작해진다. */
const TOP_SHARE = 0.95;

/**
 * 세로 위 끝이다. 점의 95%가 드는 가장 낮은 칸을 고르고, 그 위 점은 `↑ N건`으로 센다. 학교 그림(점 수십 건)은 가장 높은 점에 맞추지만
 * 지역은 점이 많아 꼬리 몇 건이 축을 다섯 배로 늘린다(김해시 합성 표본 1.5%p → 0.3%p). 이 몫은 축을 고르는 데만 쓰고 숫자로 보이지 않는다.
 */
export function topPp(gaps: readonly string[]): number {
  const sorted = gaps.map(num).toSorted((a, b) => a - b);
  const index = Math.max(0, Math.ceil(sorted.length * TOP_SHARE) - 1);
  const covered = Math.max(0, sorted[index] ?? 0);
  return TOP_STEPS.find((step) => covered <= step) ?? TOP_STEPS[TOP_STEPS.length - 1];
}

/**
 * 기간 KST 날짜 둘(`2025-11-25`·`2026-11-24`)에서 가로축을 만든다. 끝은 그날 자정 다음(그날 개찰까지 든다). 눈금은 달 한가운데 `N월`이다 —
 * 점은 달 안에 흩어지므로 달 이름을 그 달 가운데에 둔다.
 */
export function awardAxis(fromKst: string, throughKst: string): AwardAxis {
  const from = instantMilliseconds(`${fromKst}T00:00:00Z`) - KST_OFFSET_MS;
  const to = instantMilliseconds(`${throughKst}T00:00:00Z`) - KST_OFFSET_MS + DAY_MS;
  const ticks: MonthTick[] = [];
  let year = Number(fromKst.slice(0, 4));
  let month = Number(fromKst.slice(5, 7));
  for (let guard = 0; guard < 15; guard += 1) {
    const at = kstMonthMiddleMilliseconds(`${year}-${String(month).padStart(2, '0')}`);
    if (at > to) break;
    if (at >= from) ticks.push({ at, label: `${month}월` });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return { from, to, ticks };
}

export interface AwardGeometry {
  readonly height: number;
  readonly plotRight: number;
  readonly floorY: number;
  readonly bandBottom: number;
  readonly xOf: (at: number) => number;
  /** 하한선 위 %p를 세로 px로 옮긴다. 하한선 아래 값은 깊이와 상관없이 하한미달 띠 가운데다. */
  readonly yOf: (gap: number) => number;
  readonly levelY: (gap: number) => number;
}

export function awardGeometry(input: {
  readonly width: number;
  readonly height?: number;
  readonly from: number;
  readonly to: number;
  readonly top: number;
}): AwardGeometry {
  const height = input.height ?? AWARD_PLOT_HEIGHT;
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
    yOf: (gap) => (gap < 0 ? floorY + BAND_PX / 2 : scale.toPixel(gap)),
    levelY: (gap) => scale.toPixel(gap)
  };
}

export type AwardDot =
  | {
      readonly id: string;
      readonly kind: 'award';
      readonly x: number;
      readonly y: number;
      readonly award: AwardDotSource;
    }
  | {
      readonly id: string;
      readonly kind: 'mine';
      readonly x: number;
      readonly y: number;
      /** 하한선 아래로 넣은 값이다. 빨강 점에 `하한미달` 글을 팁·범례가 함께 둔다(색만으로 말하지 않는다). */
      readonly below: boolean;
      readonly bid: MyBidSource;
    };

export interface AwardPlotModel {
  readonly height: number;
  readonly dots: readonly AwardDot[];
  readonly ticks: readonly { readonly x: number; readonly label: string }[];
  readonly levels: readonly { readonly y: number; readonly label: string }[];
  readonly floorY: number;
  readonly bandBottom: number;
  readonly medianY: number | null;
  readonly plotRight: number;
}

const atOf = (dot: AwardDot) => (dot.kind === 'award' ? dot.award.at : dot.bid.at);

/** 같은 날 개찰한 점을 가운데 기준으로 옆으로 편다 — 겹친 점이 하나로 보여 공고 수를 잘못 읽지 않게. */
function spreadSameDay(dots: readonly AwardDot[], at: (dot: AwardDot) => number): AwardDot[] {
  const days = new Map<number, string[]>();
  for (const dot of dots) {
    const day = Math.floor((at(dot) + KST_OFFSET_MS) / DAY_MS);
    days.set(day, [...(days.get(day) ?? []), dot.id]);
  }
  const offsets = new Map<string, number>();
  for (const ids of days.values())
    ids.forEach((id, order) => offsets.set(id, (order - (ids.length - 1) / 2) * SAME_DAY_SPREAD));
  return dots.map((dot) => ({ ...dot, x: dot.x + (offsets.get(dot.id) ?? 0) }));
}

export function awardPlotModel(input: {
  readonly width: number;
  readonly height?: number;
  readonly from: number;
  readonly to: number;
  readonly ticks: readonly MonthTick[];
  readonly awards: readonly AwardDotSource[];
  readonly mine: readonly MyBidSource[];
  readonly showAwards: boolean;
  readonly medianPp: string | null;
  readonly top: number;
}): AwardPlotModel {
  const geometry = awardGeometry(input);
  const { plotRight, yOf, xOf } = geometry;
  const inRange = (at: number) => at >= input.from && at <= input.to;
  const awards: AwardDot[] = input.showAwards
    ? input.awards
        .filter((award) => inRange(award.at) && num(award.gapPp) <= input.top)
        .map((award) => ({
          id: award.auctionId,
          kind: 'award' as const,
          x: xOf(award.at),
          y: yOf(num(award.gapPp)),
          award
        }))
    : [];
  const mine: AwardDot[] = input.mine
    .filter((bid) => inRange(bid.at) && num(bid.gapPp) <= input.top)
    .map((bid) => ({
      id: `mine-${bid.key}`,
      kind: 'mine' as const,
      x: xOf(bid.at),
      y: yOf(num(bid.gapPp)),
      below: num(bid.gapPp) < 0,
      bid
    }));
  const shown = input.ticks.filter((tick) => inRange(tick.at));
  // 눈금 글이 서로 겹치지 않게 달 사이 폭이 좁으면 두 달마다 하나만 남긴다.
  const spacing = shown.length > 1 ? plotRight / shown.length : plotRight;
  const step = spacing < 40 ? 2 : 1;
  return {
    height: geometry.height,
    dots: spreadSameDay([...awards, ...mine], atOf),
    ticks: shown
      .filter((_, index) => index % step === (shown.length - 1) % step)
      .map((tick) => ({ x: xOf(tick.at), label: tick.label })),
    levels: [1, 2, 3].map((part) => ({
      y: geometry.levelY((input.top * part) / 3),
      label: `+${((input.top * part) / 3).toFixed(1)}%p`
    })),
    floorY: geometry.floorY,
    bandBottom: geometry.bandBottom,
    medianY: input.medianPp === null ? null : yOf(Math.min(num(input.medianPp), input.top)),
    plotRight
  };
}

/** 키보드로 옮겨 다닐 점 순서(가로 순, 같은 자리는 낙찰 점 먼저)다. */
export function keyboardOrder(dots: readonly AwardDot[]): readonly AwardDot[] {
  return dots.toSorted(
    (left, right) =>
      left.x - right.x || Number(left.kind === 'mine') - Number(right.kind === 'mine')
  );
}

/** 위 끝을 넘어 그리지 않은 낙찰 공고 수다. 보이는 기간 안에서만 센다. */
export function overTopCount(
  awards: readonly AwardDotSource[],
  span: { readonly from: number; readonly to: number; readonly top: number }
): number {
  return awards.filter(
    (award) => award.at >= span.from && award.at <= span.to && num(award.gapPp) > span.top
  ).length;
}
