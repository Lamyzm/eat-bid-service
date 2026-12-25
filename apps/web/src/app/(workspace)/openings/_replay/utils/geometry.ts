/**
 * @module 책임: 어두운 무대 안의 자리 — 번호 칸, 눈금, 그림, `낙찰 근처` 칸, 명단 — 를 무대의 크기로 정하고, 낙찰 둘레를 얼마나 넓힐지 정한다. 길이는 배율 1의
 * px에 `unit`(1rem ÷ 16)을 곱한다.
 */
import type { Rect } from '@/app/(workspace)/openings/_utils/brush';
import { between, clampTo } from '@/app/(workspace)/openings/_utils/easing';
import { floorScale } from '@/app/(workspace)/openings/_utils/scale';

import type { Replay } from './replay-model';

export interface Geometry {
  readonly unit: number;
  readonly width: number;
  readonly height: number;
  /** 번호 칸의 오른쪽 끝이다. */
  readonly drawEdge: number;
  readonly plot: Rect;
  /** 결과 장면에서 그림이 쓰는 너비다. `낙찰 근처` 칸이 서면 그만큼 좁다. */
  readonly restWidth: number;
  /** 하한과 낙찰, 또는 낙찰과 내 값이 붙어 보일 때만 서는 칸이다. */
  readonly near: { readonly x: number; readonly width: number } | null;
  /** 낙찰 단계에서 넓혀 보이는 기초금액 대비 %의 구간이다. */
  readonly zoom: { readonly low: number; readonly high: number } | null;
}

/** 눈금의 어느 구간이 그림의 높이를 채우는가다. 전체면 0부터 1까지다. */
export interface Window {
  readonly from: number;
  readonly to: number;
}

/** 넓히지 않은 눈금이다. */
export const WHOLE: Window = { from: 0, to: 1 };

/** 무대가 이보다 넓으면 옆 칸들도 넓어진다. */
const WIDE = 1560;
const NARROW_PANELS = { draw: 236, near: 196, roster: 300 };
const WIDE_PANELS = { draw: 292, near: 236, roster: 340 };
const PAD = { axis: 82, top: 70, bottom: 46, right: 24, roster: 12, near: 34 };
/** 이보다 붙어 보이면 `낙찰 근처` 칸에서 따로 넓혀 보인다. */
const CLOSE = 30;
/** `낙찰 근처` 칸을 세우고도 그림에 이만큼은 남아야 한다. */
const LEAST_PLOT = 240;
const RECOMMENDED_INSET = 9;
const ZOOM = { spread: 2.2, most: 0.4, least: 0.62, floor: 0.018, same: 1e-4 };

export const isWideStage = (width: number, unit: number): boolean => width > WIDE * unit;

export function geometryOf(
  replay: Replay,
  {
    width,
    height,
    unit
  }: { readonly width: number; readonly height: number; readonly unit: number }
): Geometry {
  const panels = isWideStage(width, unit) ? WIDE_PANELS : NARROW_PANELS;
  const drawEdge = panels.draw * unit;
  const x = drawEdge + PAD.axis * unit;
  const y = PAD.top * unit;
  const plot = {
    x,
    y,
    width: Math.max(0, width - x - (panels.roster + PAD.roster + PAD.right) * unit),
    height: Math.max(0, height - y - PAD.bottom * unit)
  };
  const nearRoom = (panels.near + PAD.near) * unit;
  const standsNear =
    isClose(replay, plot.height / unit) && plot.width - nearRoom >= LEAST_PLOT * unit;
  const restWidth = plot.width - (standsNear ? nearRoom : 0);
  return {
    unit,
    width,
    height,
    drawEdge,
    plot,
    restWidth,
    near: standsNear
      ? { x: plot.x + restWidth + PAD.near * unit, width: panels.near * unit }
      : null,
    zoom: zoomOf(replay)
  };
}

function isClose({ winner, floor, mine }: Replay, height: number): boolean {
  if (winner === null) return false;
  const apart = (left: number, right: number) =>
    Math.abs(floorScale(floor.axis, left) - floorScale(floor.axis, right)) * height;
  const won = winner.rate.percent;
  const lost = mine !== null && !winner.mine;
  return (
    apart(won, floor.rate.percent) <= CLOSE || (lost && apart(mine.top.rate.percent, won) <= CLOSE)
  );
}

function zoomOf({ winner, floor }: Replay): Geometry['zoom'] {
  if (winner === null) return null;
  const [low, high] = [floor.rate.percent, winner.rate.percent];
  const gap = Math.max(high - low, ZOOM.same);
  const half = Math.max(Math.min(ZOOM.spread * gap, ZOOM.most), ZOOM.least * gap, ZOOM.floor);
  const middle = (low + high) / 2;
  return { low: middle - half, high: middle + half };
}

/** eatbid 추천은 넣은 값이 아니라서 결과 장면의 맨 오른쪽에 따로 놓는다. */
export const recommendedAcross = ({ plot, restWidth, unit }: Geometry): number =>
  plot.x + restWidth - RECOMMENDED_INSET * unit;

/** 넓히는 동안 눈금의 구간을 카메라처럼 당긴다. 폭을 로그로 줄여야 속도가 고르게 보인다. */
export function windowAt({ zoom }: Geometry, axis: number, mix: number): Window {
  if (zoom === null || mix <= 0) return WHOLE;
  const [top, bottom] = [floorScale(axis, zoom.high), floorScale(axis, zoom.low)];
  const closest = bottom - top;
  if (closest <= 0 || closest >= 1) return WHOLE;
  const span = Math.exp(Math.log(closest) * mix);
  const remaining = (span - closest) / (1 - closest);
  const center = between((top + bottom) / 2, 0.5, remaining);
  return { from: center - span / 2, to: center + span / 2 };
}

/** 점의 반지름이다. 업체가 많으면 작아진다. */
export function dotRadius(count: number, width: number, unit: number): number {
  const least = (count > 140 ? 2.6 : 3.2) * unit;
  return clampTo((width / count) * 0.46, least, 6.5 * unit);
}
