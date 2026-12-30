/**
 * @module 책임: 로그인 그림의 재생기를 첫 화면이 선 뒤에 받아 canvas에 붙이고, 지금 장면·글을 보일 때·붙들기·장면 고르기를 그림 부품에 잇는다.
 */
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import type { ReplayPlayer } from '../utils/replay-player';
import type { SceneIndex } from '../utils/replay-shapes';

/** 그림이 어디까지 왔는지다. `poster`는 아직 서버가 그린 첫 그림이 서 있는 때다. */
export interface ReplayView {
  readonly kind: 'poster' | 'playing';
  readonly scene: SceneIndex;
  readonly captioned: boolean;
}

const POSTER: ReplayView = { kind: 'poster', scene: 0, captioned: true };

export function useOpeningReplay() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const player = useRef<ReplayPlayer | null>(null);
  /** 재생기가 오기 전에 누른 장면이다. 누른 것을 버리지 않는다. */
  const asked = useRef<SceneIndex | null>(null);
  /** 붙드는 까닭은 둘이고 따로 풀린다. 마우스가 지나갔다고 키보드로 보던 장면이 넘어가지 않는다. */
  const holds = useRef({ pointer: false, focus: false });
  /** 그림이 쉬는 동안 혼자 가는 막대의 움직임이다. */
  const barRun = useRef<Animation | undefined>(undefined);
  const [view, setView] = useState(POSTER);

  useEffect(() => {
    let left = false;
    // 못 받아도 첫 그림과 로그인은 그대로 쓸 수 있어 알리지 않는다. 그때 막대는 장면의 글만 바꾼다.
    void import('../utils/replay-player').then(
      ({ startReplay }) => {
        if (left || canvas.current === null) return;
        player.current = startReplay(canvas.current, {
          startAt: asked.current,
          held: holds.current.pointer || holds.current.focus,
          onFrame: ({ scene, progress, captioned, barRunsFor }) => {
            // 막대는 순간마다 바뀌어 React를 거치지 않는다. 장면과 글이 바뀔 때만 다시 그린다.
            bars.current.forEach((bar, index) => {
              const filled = index === scene ? progress : index < scene ? 1 : 0;
              bar?.style.setProperty('transform', `scaleX(${filled})`);
            });
            barRun.current?.cancel();
            if (barRunsFor > 0) {
              barRun.current = bars.current[scene]?.animate(
                [{ transform: `scaleX(${progress})` }, { transform: 'scaleX(1)' }],
                { duration: barRunsFor * 1000, fill: 'forwards' }
              );
            }
            setView((before) =>
              before.kind === 'playing' && before.scene === scene && before.captioned === captioned
                ? before
                : { kind: 'playing', scene, captioned }
            );
          }
        });
      },
      () => undefined
    );
    return () => {
      left = true;
      player.current?.stop();
      player.current = null;
      barRun.current?.cancel();
    };
  }, []);

  const showScene = useCallback((scene: SceneIndex) => {
    asked.current = scene;
    if (player.current === null) setView({ kind: 'poster', scene, captioned: true });
    else player.current.showScene(scene);
  }, []);
  const hold = useCallback((by: 'pointer' | 'focus', held: boolean) => {
    holds.current[by] = held;
    player.current?.hold(holds.current.pointer || holds.current.focus);
  }, []);

  return { view, canvas, bars, showScene, hold };
}
