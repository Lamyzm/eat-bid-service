/**
 * @module 책임: 그림 틀 뒤에 까는 옅은 점 바탕 — 수천~수만 점을 SVG 요소 대신 canvas 한 장에 그리고, 화면 밀도(devicePixelRatio)·틀 크기·
 * 점 자리·테마가 바뀌면 다시 그린다 — 를 소유한다. 점이 무엇인지는 모른다: 부르는 그림이 틀 안 px 자리로 옮긴 좌표만 받는다.
 */
'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * 점 지름(px)이다. 학교 점(지름 9)보다 확실히 작되 1366·2560 판에서 점 하나가 눈에 보이는 크기다 — 2px 네모는 2560 판에서 먼지처럼
 * 사라져 "전국과 견주기"가 되지 않았다(총괄 12-17).
 */
const DOT_DIAMETER_PX = 3.5;
/** 점이 성길 때 점 하나의 불투명도다. 학교 점(불투명)보다 늘 약하고, 혼자 있어도 보인다. */
const DOT_ALPHA_MAX = 0.32;
/** 점이 아주 몰렸을 때도 내려가지 않는 불투명도다. 몰린 자리는 겹침이 쌓여 짙어지므로 점 하나는 이만큼만 남긴다. */
const DOT_ALPHA_MIN = 0.08;
/** 100×100px 칸 하나에 이 수까지는 가장 진하게 그린다. 넘으면 겹침이 쌓이는 만큼 점 하나를 옅게 한다(√ 비율). */
const COMFORT_PER_CELL = 8;

/** 점이 몰린 정도에 맞춘 점 하나의 불투명도다. 판 넓이 대비 점 수로 정한다 — 같은 점 수라도 넓은 판에서는 덜 옅어진다. */
export function hazeAlpha(pointCount: number, width: number, height: number): number {
  const cells = Math.max(1, (width * height) / 10_000);
  const perCell = pointCount / cells;
  if (perCell <= COMFORT_PER_CELL) return DOT_ALPHA_MAX;
  return Math.max(DOT_ALPHA_MIN, DOT_ALPHA_MAX * Math.sqrt(COMFORT_PER_CELL / perCell));
}

/**
 * canvas에 칠할 색이다. 토큰 파일이 유일한 원천이라 글자값을 두지 않고, canvas에 단 글자 색 클래스(`text-ink-3`)의 계산 값을 읽는다.
 * 테마(밝게·어둡게)가 바뀌면 토큰 값이 바뀌므로 `html`의 class·data 속성 변화 때 다시 읽는다.
 */
function useInkColor(canvas: { readonly current: HTMLCanvasElement | null }): string | null {
  const [color, setColor] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      const element = canvas.current;
      if (element !== null) setColor(getComputedStyle(element).color);
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'style']
    });
    return () => observer.disconnect();
  }, [canvas]);
  return color;
}

export function PlotHaze({
  width,
  height,
  pixels
}: {
  readonly width: number;
  readonly height: number;
  /** 틀 안 px 좌표를 `[x0, y0, x1, y1, …]`로 편 것이다. 틀 밖으로 뺄 점은 부르는 쪽이 이미 걸렀다. */
  readonly pixels: Float32Array;
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const color = useInkColor(canvas);
  useEffect(() => {
    const element = canvas.current;
    if (element === null || color === null) return;
    // 화면 밀도에 맞춰 칠할 칸을 늘린다 — 1px 칸으로 그리면 고밀도 화면에서 점이 번진다. 브라우저 확대를 바꾸면 틀 폭도 바뀌어 다시 온다.
    const ratio = window.devicePixelRatio || 1;
    element.width = Math.max(1, Math.round(width * ratio));
    element.height = Math.max(1, Math.round(height * ratio));
    const context = element.getContext('2d');
    if (context === null) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.fillStyle = color;
    context.globalAlpha = hazeAlpha(pixels.length / 2, width, height);
    const radius = DOT_DIAMETER_PX / 2;
    for (let index = 0; index + 1 < pixels.length; index += 2) {
      // 점마다 따로 칠한다 — 한 path에 모아 한 번 칠하면 겹친 자리에서 알파가 쌓이지 않아 몰림이 보이지 않는다.
      context.beginPath();
      context.arc(pixels[index] ?? 0, pixels[index + 1] ?? 0, radius, 0, Math.PI * 2);
      context.fill();
    }
  }, [width, height, pixels, color]);
  return (
    <canvas
      ref={canvas}
      aria-hidden='true'
      data-slot='plot-haze'
      className='pointer-events-none absolute top-0 left-0 text-ink-3'
      style={{ width, height }}
    />
  );
}
