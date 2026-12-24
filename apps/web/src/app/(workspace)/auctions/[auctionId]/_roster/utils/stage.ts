/**
 * @module 책임: 펼친 명단 돋보기의 자리 셈을 맡는다 — 위의 명단 띠, 아래의 큰 유리, 처음 보는 곳, 끌었을 때 보는 곳. 띠와 유리의 가로축이 달라 어디를 끌었는지에
 * 따라 다르게 옮긴다.
 */
import type { LensPlace, LensWindow } from './lens';
import type { Spot } from './spots';

export const ZOOMS = [
  { span: 0.08, label: '아주 가까이' },
  { span: 0.2, label: '가까이' },
  { span: 0.8, label: '넓게' }
] as const;

export const STRIP_Y = 34;
/** 띠의 양 끝 여백이다. 띠를 덮는 막대의 손잡이가 같은 자리에서 끝난다. */
const EDGE = 12;

export interface Stage {
  readonly from: number;
  readonly to: number;
  readonly place: LensPlace;
}

/** 좁고 낮은 자리(휴대폰)에서는 유리 오른쪽에 배율 단추가 서므로 유리가 왼쪽으로 비킨다. */
const NARROW = 440;
const LOW = 340;
const ZOOM_ROOM = 104;

export function stageOf(width: number, height: number): Stage {
  const cx = (width < NARROW && height < LOW ? width - ZOOM_ROOM : width) / 2;
  const radius = Math.max(40, Math.min(cx - 14, (height - 112) / 2));
  return {
    from: EDGE,
    to: width - EDGE,
    place: { cx, cy: height - radius - 10, radius }
  };
}

type Domain = readonly [number, number];

/** 유리를 끌면 안의 점이 손가락을 따라오도록 보는 곳이 반대로 간다. */
export function lensDrag({ place }: Stage, span: number, from: number, moved: number): number {
  return from - (moved * span) / (2 * place.radius * 0.92);
}

export function clampTo([low, high]: Domain, value: number): number {
  return Math.max(low, Math.min(high, value));
}

/** 처음 보는 곳이다. 내 값이 있으면 그 자리, 없으면 낙찰과 eatbid 값의 가운데다. */
export function firstWindow(spots: readonly Spot[]): LensWindow {
  const at = (kind: Spot['kind']) => spots.find((spot) => spot.kind === kind)?.rate.at;
  const mine = at('mine');
  if (mine !== undefined) return { center: mine, span: 0.08 };
  const won = at('won') ?? spots[0]?.rate.at ?? 90;
  const eatbid = at('eatbid') ?? won;
  return { center: (won + eatbid) / 2, span: Math.abs(won - eatbid) > 0.18 ? 0.8 : 0.2 };
}
