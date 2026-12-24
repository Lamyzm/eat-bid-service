/**
 * @module 책임: 접힌 명단 칸의 그림에서 띠와 돋보기와 이름표가 설 자리를 정한다. 칸이 세로로 길면 띠가 아래에, 넓으면 돋보기 옆에 서고, 유리가 작아 eatbid 값의 이름이 안에
 * 못 서면 유리를 옆으로 밀고 빈 쪽에 적는다.
 */
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { beamView, TEXT_DROP, type BeamView } from './beam';
import { faceWindow, grownLens, lensView, type LensPlace, type LensView } from './lens';
import type { Spot } from './spots';

const UPRIGHT = 560;
/** 띠가 이보다 길면 점을 키운다. */
const BEAM_ROOMY = 420;
/** 유리가 이보다 작으면 이름표가 하나도 못 선다. 띠만 남긴다. */
const LENS_MIN = 64;
/** 유리가 이보다 크면 안의 점과 글자도 같은 비율로 커진다. 끝없이 커지지는 않는다. */
const LENS_PLAIN = 128;
const LENS_GROW = 2;
/** 유리 옆에 `eatbid 추천`과 값이 서는 데 드는 폭이다. */
const ASIDE_ROOM = 118;
/** 이름표가 오른쪽에 설 때 유리 테두리와 점 사이에 더 두는 폭이다. */
const ASIDE_GAP = 10;

/** 유리 테두리와 띠의 점 사이다. */
const RIM = 7;
/** 세로로 긴 칸에서 유리 위에 두는 틈이다. */
const HEAD = 5;
/** 참여 업체가 아주 많으면 점을 작게 그려 쌓이는 높이를 줄인다. 이보다 작으면 점으로 보이지 않는다. */
const DOT_LEAST = 1.5;
/** 가장 낮은 점과 아래 글자의 밑줄 사이다. 글자 높이가 들어간다. */
const TEXT_CLEAR = 11;

export interface FaceLens {
  readonly grow: number;
  readonly place: LensPlace;
  readonly view: LensView;
}

export interface FaceFigure {
  readonly beam: BeamView;
  readonly beamY: number;
  readonly lens: FaceLens | null;
  /** 유리 밖 빈 쪽에 이름을 적을 값이다. */
  readonly aside: { readonly spot: Spot; readonly x: number; readonly y: number } | null;
}

function unnamedEatbid(view: LensView): Spot | undefined {
  if (view.tags.some(({ spot }) => spot.kind === 'eatbid')) return undefined;
  return view.dots.find(({ spot }) => spot.kind === 'eatbid')?.spot;
}

function isClear({ dots, textY }: BeamView): boolean {
  return dots.every(({ y, radius }) => y + radius + TEXT_CLEAR <= textY);
}

export function faceFigure(input: {
  readonly width: number;
  readonly height: number;
  readonly spots: readonly Spot[];
  readonly floor: Rate | null;
  readonly floorRate: number;
}): FaceFigure {
  const { width, height, spots, floor, floorRate } = input;
  const upright = width < UPRIGHT || width < height * 1.5;
  const beamOf = (y: number, radius: number) =>
    beamView({
      from: upright ? 14 : 10,
      to: width - (upright ? 14 : 50),
      y,
      radius,
      floorRate,
      floor,
      spots
    });
  const beamAt = (y: number): BeamView => {
    let radius = upright ? (width < BEAM_ROOMY ? 3 : 4.5) : 6;
    let view = beamOf(y, radius);
    while (radius > DOT_LEAST && !isClear(view)) {
      radius -= 0.5;
      view = beamOf(y, radius);
    }
    return view;
  };
  // 아래에 선 띠는 글자가 내려간 만큼 위로 올라가야 글자가 칸 안에 남는다.
  const lowest = height - 44;
  const beamY = upright ? lowest - (beamAt(lowest).textY - lowest - TEXT_DROP) : height / 2;
  const beam = beamAt(beamY);
  const radius = upright ? Math.min(height / 2 - 40, width / 2 - 20) : height / 2 - 14;
  if (radius < LENS_MIN) return { beam, beamY, lens: null, aside: null };

  const lensOf = (cx: number, size: number): FaceLens => {
    const circle = { cx, cy: upright ? size + HEAD : height / 2, radius: size };
    const { grow, place } = grownLens(circle, LENS_PLAIN, LENS_GROW);
    const view = lensView({ place, window: faceWindow(spots), spots, floor, roomy: false });
    return { grow, place, view };
  };
  // 유리가 띠의 점을 가리면 가리지 않을 때까지 줄인다. 그러다 이름표가 빠지면 줄이지 않는다.
  const hides = (cx: number, size: number) =>
    beam.dots.some((dot) => Math.hypot(dot.x - cx, dot.y - size - HEAD) < size + dot.radius + RIM);
  const lensAt = (cxOf: (size: number) => number): FaceLens => {
    const full = lensOf(cxOf(radius), radius);
    if (!upright) return full;
    for (let size = radius; size >= LENS_MIN; size -= 1) {
      if (hides(cxOf(size), size)) continue;
      const clear = lensOf(cxOf(size), size);
      return clear.view.tags.length < full.view.tags.length ? full : clear;
    }
    return full;
  };
  const middle = lensAt((size) => (upright ? width / 2 : size + 30));
  const asideRoom = ASIDE_ROOM + (beam.beyond > 0 ? ASIDE_GAP : 0);
  const spot = upright && width - 2 * radius > asideRoom ? unnamedEatbid(middle.view) : undefined;
  if (spot === undefined) return { beam, beamY, lens: middle, aside: null };
  // 띠 위 오른쪽 끝에 `더 높은 값 1곳`이 서면 유리는 왼쪽으로 간다.
  const swapped = beam.beyond > 0;
  const lens = lensAt((size) => (swapped ? size + 10 : width - size - 10));
  const x = swapped ? width - ASIDE_ROOM + 8 : 0;
  return { beam, beamY, lens, aside: { spot, x, y: lens.place.cy * lens.grow } };
}
