/**
 * @module 책임: 하루 그림(`DayPicture`)을 canvas 하나에 붙이고 장면과 고른 공고가 바뀔 때 넘겨준다. 화면이 숨으면 멈추고, 다시 보이면 앞 그림을 그대로
 * 둔다.
 */
'use client';

import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

import type { Curtain } from '@/app/(workspace)/openings/_utils/curtain';
import { watchCanvas } from '@/shared/ui/plot/canvas';

import type { Spot } from '../utils/hit';
import { DayPicture, type Scene } from '../utils/picture';

export interface DrawnPicture {
  readonly canvas: RefObject<HTMLCanvasElement | null>;
  /** 화면의 그 자리에 있는 공고다. 줄이 옮겨 가는 동안과 빈자리는 null이다. */
  readonly noticeAt: (pointer: {
    readonly clientX: number;
    readonly clientY: number;
  }) => number | null;
  /** 그 공고의 줄이 선 자리다. 다시 보기가 여기서 넓어진다. */
  readonly curtain: (index: number) => Curtain | null;
}

export function useDayPicture(scene: Scene, picked: number | null): DrawnPicture {
  const canvas = useRef<HTMLCanvasElement>(null);
  const picture = useRef<DayPicture | null>(null);

  useLayoutEffect(() => {
    const element = canvas.current;
    if (element === null) return;
    const drawn = (picture.current ??= new DayPicture(element));
    const refit = () => drawn.refit();
    const unwatch = watchCanvas(element, refit);
    // 글꼴이 늦게 오면 글자 폭이 달라져 이름 자리를 다시 잡는다.
    document.fonts.addEventListener('loadingdone', refit);
    return () => {
      document.fonts.removeEventListener('loadingdone', refit);
      unwatch();
      drawn.stop();
    };
  }, []);

  useLayoutEffect(() => {
    picture.current?.show(scene);
    picture.current?.pick(picked);
  }, [scene, picked]);

  const noticeAt = useCallback<DrawnPicture['noticeAt']>(({ clientX, clientY }) => {
    const box = canvas.current?.getBoundingClientRect();
    if (box === undefined) return null;
    const spot: Spot = { x: clientX - box.left, y: clientY - box.top };
    return picture.current?.at(spot) ?? null;
  }, []);

  const curtain = useCallback((index: number) => picture.current?.curtain(index) ?? null, []);

  return { canvas, noticeAt, curtain };
}
