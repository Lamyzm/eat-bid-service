/**
 * @module 책임: 접힌 명단 칸의 그림에서 띠와 돋보기와 이름표가 설 자리를 정한다. 칸이 세로로 길면 띠가 아래에, 넓으면 돋보기 옆에 서고, 유리가 작아 eatbid 값의 이름이 안에
 * 못 서면 유리를 옆으로 밀고 빈 쪽에 적는다.
 */
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { beamView, type BeamView } from './beam';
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

export function faceFigure(input: {
  readonly width: number;
  readonly height: number;
  readonly spots: readonly Spot[];
  readonly floor: Rate | null;
  readonly floorRate: number;
}): FaceFigure {
  const { width, height, spots, floor, floorRate } = input;
  const upright = width < UPRIGHT || width < height * 1.5;
  const beamY = upright ? height - 44 : height / 2;
  const beam = beamView({
    from: upright ? 14 : 10,
    to: width - (upright ? 14 : 50),
    y: beamY,
    radius: upright ? (width < BEAM_ROOMY ? 3 : 4.5) : 6,
    floorRate,
    floor,
    spots
  });
  const radius = upright ? Math.min(height / 2 - 40, width / 2 - 20) : height / 2 - 14;
  if (radius < LENS_MIN) return { beam, beamY, lens: null, aside: null };

  const cy = upright ? radius + 8 : height / 2;
  const lensAt = (cx: number): FaceLens => {
    const { grow, place } = grownLens({ cx, cy, radius }, LENS_PLAIN, LENS_GROW);
    const view = lensView({ place, window: faceWindow(spots), spots, floor, roomy: false });
    return { grow, place, view };
  };
  const middle = lensAt(upright ? width / 2 : radius + 30);
  const asideRoom = ASIDE_ROOM + (beam.beyond > 0 ? ASIDE_GAP : 0);
  const spot = upright && width - 2 * radius > asideRoom ? unnamedEatbid(middle.view) : undefined;
  if (spot === undefined) return { beam, beamY, lens: middle, aside: null };
  // 띠 위 오른쪽 끝에 `더 높은 값 1곳`이 서면 유리는 왼쪽으로 간다.
  return beam.beyond > 0
    ? { beam, beamY, lens: lensAt(radius + 10), aside: { spot, x: width - ASIDE_ROOM + 8, y: cy } }
    : { beam, beamY, lens: lensAt(width - radius - 10), aside: { spot, x: 0, y: cy } };
}
