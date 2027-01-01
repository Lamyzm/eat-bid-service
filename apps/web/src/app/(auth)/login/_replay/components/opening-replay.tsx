/**
 * @module 책임: 로그인 화면의 그림 — 지금 장면의 큰 칸(진행 막대와 글)과 다음 장면이 기다리는 좁은 칸 둘 — 을 조립한다. 칸의 색과 그림은 뒤에 깔린 canvas가
 * 칠하고, 재생기가 오기 전에는 첫 HTML의 로고가 서 있다.
 */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';

import { useOpeningReplay } from '../hooks/use-opening-replay';
import { REPLAY_SCENES } from '../utils/replay-data';
import { nextOf, previousOf, type SceneIndex } from '../utils/replay-shapes';
import { ReplayCaptions } from './replay-captions';
import { ReplayPoster } from './replay-poster';
import { ReplaySlot } from './replay-slot';
import './opening-replay.css';

export function OpeningReplay() {
  const { view, canvas, main, next, last, bars, showScene, hold, pauseByTouch } =
    useOpeningReplay();
  const [picked, setPicked] = useState<{ scene: SceneIndex; turn: number } | null>(null);
  const waiting = view.kind === 'poster';
  const slots = [
    { ref: next, scene: nextOf(view.scene) },
    { ref: last, scene: previousOf(view.scene) }
  ];
  return (
    <section
      aria-label='개찰 그림'
      data-scene={REPLAY_SCENES[view.scene]!.id}
      data-playing={waiting ? undefined : ''}
      className='login-replay'
      // 좁은 칸 위에서도 멈춘다. 누르려는 사이에 장면이 넘어가면 커서 아래의 칸이 다른 장면으로 바뀐다.
      onPointerEnter={(event) => hold('pointer', event.pointerType === 'mouse')}
      onPointerLeave={() => hold('pointer', false)}
    >
      {waiting ? <ReplayPoster /> : null}
      <canvas ref={canvas} aria-hidden className='login-canvas' />
      <div
        ref={main}
        data-ground={REPLAY_SCENES[view.ground]!.id}
        className='login-scene-tile'
        // 올려 둘 마우스가 없는 휴대폰에서는 눌러서 멈추고 다시 눌러 이어 간다. 밀어 올리는 손가락은 `pointerup`이 오지 않아 세지 않는다.
        onPointerUp={(event) => {
          if (event.pointerType === 'touch') pauseByTouch();
        }}
      >
        <div aria-hidden className={cn('login-bars', view.standing && 'login-bars-on')}>
          {REPLAY_SCENES.map(({ id }, index) => (
            <span key={id} className='login-bar'>
              <span
                ref={(bar) => {
                  bars.current[index] = bar;
                }}
                className='login-bar-fill'
              />
            </span>
          ))}
        </div>
        <ReplayCaptions shown={view.captioned ? view.scene : null} />
      </div>
      {slots.map(({ ref, scene }, place) => (
        <ReplaySlot
          key={place}
          ref={ref}
          scene={REPLAY_SCENES[scene]!}
          named={view.slotted}
          // 재생기가 오기 전에는 좁은 칸이 아직 없다. 온 뒤에도 칸이 서기 전에 누른 것은 재생기가 받지 않는다.
          inert={waiting}
          onClick={() => {
            if (showScene(scene)) setPicked((before) => ({ scene, turn: (before?.turn ?? 0) + 1 }));
          }}
          onFocusVisible={(focused) => hold('focus', focused)}
        />
      ))}
      {/* 누른 칸의 이름이 곧바로 다음 장면으로 바뀌어, 읽어 주는 글만 듣는 사람은 무엇이 나왔는지 모른다. 저절로 넘어간 장면은 말하지 않는다. */}
      <span role='status' className='sr-only'>
        {picked === null ? null : (
          <span key={picked.turn}>{REPLAY_SCENES[picked.scene]!.title.join(' ')}</span>
        )}
      </span>
    </section>
  );
}
