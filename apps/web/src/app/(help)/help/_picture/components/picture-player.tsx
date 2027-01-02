/** @module 책임: 그림 한 장과 그 아래 멈춤 단추를 그리고, 그림의 차례(`usePictureTurn`)를 CSS가 읽는 표지로 단다. 그림 속 글은 따로 읽지 않고 이름 하나로 읽힌다. */
'use client';

import type { ReactNode } from 'react';

import { Button } from '@/shared/ui/button';

import { usePictureTurn } from '../hooks/use-picture-turn';
import './picture-motion.css';

export function PicturePlayer({
  label,
  moves,
  children
}: {
  readonly label: string;
  readonly moves: boolean;
  readonly children: ReactNode;
}) {
  const { stage, phase, held, round, toggle, onAnimationEnd } = usePictureTurn(moves);
  return (
    <>
      <div
        ref={stage}
        data-slot='help-picture'
        data-phase={phase}
        role='img'
        aria-label={label}
        onAnimationEnd={onAnimationEnd}
      >
        <div key={round} data-slot='picture-window' aria-hidden='true'>
          {children}
        </div>
      </div>
      {moves ? (
        <Button data-slot='picture-hold' onClick={toggle}>
          {held ? '그림 다시 보기' : '그림 멈추기'}
        </Button>
      ) : null}
    </>
  );
}
