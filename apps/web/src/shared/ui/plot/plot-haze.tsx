/**
 * @module 책임: 그림 틀 뒤에 까는 옅은 점 바탕 — 수천~수만 점을 SVG 요소 대신 canvas 한 장에 그리고, 화면 밀도(devicePixelRatio)·틀 크기·
 * 점 자리·테마가 바뀌면 다시 그린다 — 를 소유한다. 점이 무엇인지는 모른다: 부르는 그림이 틀 안 px 자리로 옮긴 좌표만 받는다.
 */
'use client';

import { useEffect, useRef, useState } from 'react';

/** 점 한 변(px)이다. 겹친 점은 알파가 쌓여 진해지므로 점이 몰린 자리가 짙게 보인다. */
const DOT_PX = 2;
/** 점 하나의 불투명도다. 학교 점·하한선 아래 바탕이라 혼자서는 거의 보이지 않고 몰려야 보인다. */
const DOT_ALPHA = 0.28;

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
    context.globalAlpha = DOT_ALPHA;
    const half = DOT_PX / 2;
    for (let index = 0; index + 1 < pixels.length; index += 2) {
      context.fillRect(
        (pixels[index] ?? 0) - half,
        (pixels[index + 1] ?? 0) - half,
        DOT_PX,
        DOT_PX
      );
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
