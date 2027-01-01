/**
 * @module 책임: 로그인 그림의 재생기를 첫 화면이 선 뒤에 받아 canvas에 붙이고, 지금 장면·글과 옆 칸을 보일 때·장면 막대·붙들기·장면 고르기를 그림 부품에 잇는다.
 */
'use client';

import { useEffect, useRef, useState } from 'react';

import { measureRoom } from '../utils/measure-room';
import type { ReplayPlayer } from '../utils/replay-player';
import type { ReplayTime, SceneIndex } from '../utils/replay-shapes';

/** 그림이 어디까지 왔는지다. `poster`는 아직 첫 HTML의 로고가 서 있는 때다. */
interface ReplayView {
  readonly kind: 'poster' | 'playing';
  readonly scene: SceneIndex;
  readonly ground: SceneIndex;
  readonly captioned: boolean;
  readonly slotted: boolean;
  readonly standing: boolean;
  readonly chosen: boolean;
}

const POSTER: ReplayView = {
  kind: 'poster',
  scene: 0,
  ground: 0,
  captioned: false,
  slotted: false,
  standing: false,
  chosen: false
};

interface Holds {
  readonly pointer: boolean;
  readonly touch: boolean;
  readonly focus: boolean;
}
const FREE: Holds = { pointer: false, touch: false, focus: false };
const isHeld = ({ pointer, touch, focus }: Holds) => pointer || touch || focus;

export function useOpeningReplay() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const last = useRef<HTMLButtonElement>(null);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const player = useRef<ReplayPlayer | null>(null);
  /** 떠날 때 그림이 가 있던 자리다. 도움말에 다녀와도 로고가 다시 나오지 않고 이어 간다. */
  const leftAt = useRef<ReplayTime | null>(null);
  /** 멈추는 까닭은 셋이고 따로 풀린다. 마우스가 지나갔다고 키보드로 보던 장면이 넘어가지 않는다. */
  const holds = useRef(FREE);
  /** 그림이 쉬는 동안 혼자 가는 막대의 움직임이다. */
  const barRun = useRef<Animation | undefined>(undefined);
  const [view, setView] = useState(POSTER);

  useEffect(() => {
    let left = false;
    // 못 받아도 로고와 로그인은 그대로 쓸 수 있어 알리지 않는다.
    void import('../utils/replay-player').then(
      ({ startReplay }) => {
        const [drawing, tiles] = [canvas.current, [main.current, next.current, last.current]];
        const [mainTile, nextTile, lastTile] = tiles;
        if (left || !drawing || !mainTile || !nextTile || !lastTile) return;
        player.current = startReplay(drawing, {
          from: leftAt.current,
          measure: () => measureRoom(drawing, { main: mainTile, next: nextTile, last: lastTile }),
          held: isHeld(holds.current),
          onFrame: ({
            scene,
            ground,
            progress,
            captioned,
            slotted,
            standing,
            chosen,
            barRunsFor
          }) => {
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
              before.kind === 'playing' &&
              before.scene === scene &&
              before.ground === ground &&
              before.captioned === captioned &&
              before.slotted === slotted &&
              before.standing === standing &&
              before.chosen === chosen
                ? before
                : { kind: 'playing', scene, ground, captioned, slotted, standing, chosen }
            );
          }
        });
      },
      () => undefined
    );
    return () => {
      left = true;
      if (player.current !== null) leftAt.current = player.current.stop();
      player.current = null;
      barRun.current?.cancel();
      // 숨은 화면의 단추에서는 초점이 떠났다는 알림이 오지 않을 수 있다. 남겨 두면 돌아왔을 때 첫 장면에 멈춰 있다.
      holds.current = FREE;
    };
  }, []);

  const hold = (by: keyof Holds, held: boolean) => {
    holds.current = { ...holds.current, [by]: held };
    player.current?.hold(isHeld(holds.current));
  };
  const pauseByTouch = () => hold('touch', !holds.current.touch);
  const showScene = (scene: SceneIndex) => {
    // 멈춰 둔 사람이 다른 장면을 고르면 다시 이어 간다. 재생기가 받지 않은 누름은 멈춤도 풀지 않는다.
    if (player.current?.showScene(scene)) hold('touch', false);
  };

  return { view, canvas, main, next, last, bars, showScene, hold, pauseByTouch };
}
