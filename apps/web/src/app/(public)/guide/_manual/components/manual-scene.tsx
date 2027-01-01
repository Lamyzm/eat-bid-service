/**
 * @module 책임: 움직이는 그림 하나의 틀 — 비율로 잡은 자리, 커서와 누름 고리, `멈춤`·`재생` 단추 — 을 그리고 차례에 잇는다(#1633). 장면의 모습은 서버가
 * 그려 `children`으로 준다.
 */
'use client';

import type { ReactNode } from 'react';

import { cssVars } from '@/shared/lib/css-vars';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { useScenePlayer } from '../hooks/use-scene-player';
import type { SceneName } from '../utils/manual-steps';
import { SCENE_SIZES } from '../utils/scene-places';
import { scenePhase } from '../utils/scene-turn';
import { useSceneTurns } from './scene-turns';

import './manual-scene.css';

export function ManualScene({
  name,
  no,
  alt,
  children
}: {
  readonly name: SceneName;
  readonly no: number;
  readonly alt: string;
  readonly children: ReactNode;
}) {
  const { turn, tell } = useSceneTurns();
  const phase = scenePhase(turn, no);
  const stage = useScenePlayer({ name, no, phase, round: turn.round, tell });
  const moving = turn.now === no && !turn.stopped;
  return (
    <div data-slot='manual-scene-room'>
      <div
        ref={stage}
        role='img'
        aria-label={alt}
        data-slot='manual-scene'
        data-scene={name}
        data-phase={phase}
        style={cssVars({ '--ratio': SCENE_SIZES[name].join(' / ') })}
      >
        {children}
        <i data-slot='scene-ripple' data-part='ripple-1' />
        {name === 'business' ? <i data-slot='scene-ripple' data-part='ripple-2' /> : null}
        <span data-slot='scene-cursor' data-part='cursor'>
          <svg viewBox='0 0 24 30' data-part='cursor-arrow'>
            <path d='M3 2v21.5l5.2-4.9 3.5 8.1 4-1.7-3.5-8h7.3z' />
          </svg>
        </span>
      </div>
      <Button
        data-slot='manual-hold'
        aria-label={`${no}번 그림 ${moving ? '멈추기' : '움직이기'}`}
        onClick={() => tell({ type: 'pressed', no })}
      >
        {moving ? <Icons.pause aria-hidden='true' /> : <Icons.play aria-hidden='true' />}
        {moving ? '멈춤' : '재생'}
      </Button>
    </div>
  );
}
