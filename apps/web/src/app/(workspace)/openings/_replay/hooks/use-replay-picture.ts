/**
 * @module 책임: 다시 보기 그림(`ReplayPicture`)을 canvas 하나에 붙이고, 처음 설 때 열고 닫으라면 닫는다. 화면이 숨으면 멈추고, 다시 보이면 그 자리에서
 * 이어진다.
 */
'use client';

import { useEffectEvent, useLayoutEffect, useRef, type RefObject } from 'react';

import type { Curtain } from '@/app/(workspace)/openings/_utils/curtain';
import { watchCanvas } from '@/shared/ui/plot/canvas';

import { ReplayPicture, type Film } from '../utils/replay-picture';

export interface Doors {
  /** 넓어지기 시작하는 자리다. 줄이나 행을 눌러 연 것이 아니면 null이고 무대가 바로 선다. */
  readonly opensFrom: () => Curtain | null;
  readonly closesTo: () => Curtain | null;
  readonly onClosed: () => void;
}

export function useReplayPicture({
  film,
  open,
  pickedId,
  doors
}: {
  readonly film: Film | null;
  readonly open: boolean;
  readonly pickedId: string | null;
  readonly doors: Doors;
}): RefObject<HTMLCanvasElement | null> {
  const canvas = useRef<HTMLCanvasElement>(null);
  const picture = useRef<ReplayPicture | null>(null);
  const isOpen = useRef(false);

  const move = useEffectEvent((drawn: ReplayPicture, opens: boolean) => {
    if (opens === isOpen.current) return;
    isOpen.current = opens;
    if (opens) drawn.open(doors.opensFrom());
    else drawn.close(doors.closesTo(), doors.onClosed);
  });

  useLayoutEffect(() => {
    const element = canvas.current;
    if (element === null) return;
    const drawn = (picture.current ??= new ReplayPicture(element));
    const refit = () => drawn.refit();
    const unwatch = watchCanvas(element, refit);
    // 글꼴이 늦게 오면 글자 폭이 달라져 이름표의 자리를 다시 잡는다.
    document.fonts.addEventListener('loadingdone', refit);
    return () => {
      document.fonts.removeEventListener('loadingdone', refit);
      unwatch();
      drawn.stop();
    };
  }, []);

  useLayoutEffect(() => {
    const drawn = picture.current;
    if (drawn === null) return;
    drawn.show(film);
    drawn.pick(pickedId);
    move(drawn, open);
  }, [film, pickedId, open]);

  return canvas;
}
