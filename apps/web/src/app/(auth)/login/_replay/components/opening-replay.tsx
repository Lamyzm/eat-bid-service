/**
 * @module 책임: 로그인 화면의 그림 — 지금 장면의 큰 칸(진행 막대와 글)과 다음 장면이 기다리는 좁은 칸 둘 — 을 조립한다. 칸의 색과 그림은 뒤에 깔린 canvas가
 * 칠하고, 재생기가 오기 전에는 첫 HTML의 로고가 서 있다.
 */
'use client';

import { cn } from '@/shared/lib/cn';

import { useOpeningReplay } from '../hooks/use-opening-replay';
import { REPLAY_SCENES } from '../utils/replay-data';
import { nextOf, previousOf } from '../utils/replay-shapes';
import { ReplayCaptions } from './replay-captions';
import { ReplayPoster } from './replay-poster';
import { ReplaySlot } from './replay-slot';
import './opening-replay.css';

export function OpeningReplay() {
  const { view, canvas, main, next, last, bars, showScene, hold } = useOpeningReplay();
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
    >
      {waiting ? <ReplayPoster /> : null}
      <canvas ref={canvas} aria-hidden className='login-canvas' />
      <div
        ref={main}
        data-ground={REPLAY_SCENES[view.ground]!.id}
        className='login-scene-tile'
        onPointerEnter={(event) => hold('pointer', event.pointerType === 'mouse')}
        onPointerLeave={() => hold('pointer', false)}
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
          // 재생기가 오기 전에는 좁은 칸이 아직 없다.
          inert={waiting}
          onClick={() => showScene(scene)}
          onFocusVisible={(focused) => hold('focus', focused)}
        />
      ))}
    </section>
  );
}
