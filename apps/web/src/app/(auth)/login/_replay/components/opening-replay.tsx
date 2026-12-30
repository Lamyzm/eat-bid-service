/**
 * @module 책임: 로고의 네모 자리에 서는 그림 창과 그 아래 장면 막대 셋·글을 그린다. 첫 그림은 서버가 그린 `poster`이고, 재생기가 오면 canvas가 이어받는다.
 */
'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

import { LoginShapes } from '@/app/(auth)/login/_components/login-shapes';
import { useOpeningReplay } from '../hooks/use-opening-replay';
import { REPLAY_SCENES } from '../utils/replay-data';
import type { SceneIndex } from '../utils/replay-shapes';
import './opening-replay.css';

const SCENES = REPLAY_SCENES.map((scene, index) => ({ ...scene, index: index as SceneIndex }));

/** 덩이 안에서는 줄이 갈라지지 않고 덩이 사이에서만 갈라진다. */
function Unbroken({ parts }: { readonly parts: readonly string[] }) {
  return parts.map((part, index) => (
    <span key={part}>
      {index === 0 ? null : parts[index - 1]?.endsWith('~') ? <wbr /> : ' '}
      <span className='login-unbroken'>{part}</span>
    </span>
  ));
}

export function OpeningReplay({ poster }: { readonly poster: ReactNode }) {
  const { view, canvas, bars, showScene, hold } = useOpeningReplay();
  // 다른 화면에 갔다가 돌아오면 브라우저가 CSS 움직임을 처음부터 다시 돌린다. 한 번 펼쳐진 로고는 그대로 둔다.
  const [unfolded, setUnfolded] = useState(false);
  const shapes = useRef<HTMLDivElement>(null);
  // 펼침은 첫 HTML의 CSS로 시작한다. 이 코드가 그보다 늦게 붙으면 끝났다는 알림이 이미 지나갔으므로, 남은 움직임이 없는지 직접 본다.
  useEffect(() => {
    if (shapes.current?.getAnimations().length === 0) setUnfolded(true);
  }, []);
  return (
    <section aria-label='개찰 그림' className='login-replay'>
      <LoginShapes
        shapesRef={shapes}
        unfolds={!unfolded}
        onUnfolded={() => setUnfolded(true)}
        onPointerEnter={(event) => hold('pointer', event.pointerType === 'mouse')}
        onPointerLeave={() => hold('pointer', false)}
      >
        {view.kind === 'poster' ? poster : null}
        <canvas ref={canvas} aria-hidden className='login-figure' />
      </LoginShapes>
      <div role='group' aria-label='장면 고르기' className='login-picks'>
        {SCENES.map(({ pick, index }) => (
          <Button
            key={pick}
            type='button'
            variant='ghost'
            interaction='quiet'
            aria-label={pick}
            aria-current={view.scene === index ? 'true' : undefined}
            className='login-pick'
            onClick={() => showScene(index)}
            // 키보드로 막대에 와 있는 동안은 그 장면에 머문다. 마우스로 누른 막대는 초점이 남아도 계속 이어진다.
            onFocus={(event) => hold('focus', event.currentTarget.matches(':focus-visible'))}
            onBlur={() => hold('focus', false)}
          >
            <span className='login-pick-track'>
              <span
                ref={(bar) => {
                  bars.current[index] = bar;
                }}
                className='login-pick-fill'
              />
            </span>
          </Button>
        ))}
      </div>
      <div className='login-captions'>
        {SCENES.map(({ pick, title, detail, example, index }) => {
          const shown = view.captioned && view.scene === index;
          return (
            <div
              key={pick}
              aria-hidden={!shown}
              className={cn('login-caption', shown && 'login-caption-on')}
            >
              <p className='login-caption-title'>
                <Unbroken parts={title} />
              </p>
              <p className='login-caption-detail'>
                {example ? <span className='login-example'>예시</span> : null}
                <Unbroken parts={detail} />
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
