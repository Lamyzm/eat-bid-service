/** @module 책임: 움직이는 그림 하나를 차례(`scene-turn`)에 잇는다(#1633). 화면에 얼마나 보이는지 알리고, 차례가 되면 움직이고, 아니면 첫 장면에 세운다. */
import { useEffect, useEffectEvent, useRef } from 'react';

import type { SceneName } from '../utils/manual-steps';
import { createScenePlayer, type ScenePlayer } from '../utils/scene-player';
import { SCENE_SCRIPTS } from '../utils/scene-scripts';
import type { ScenePhase, SceneTurnEvent } from '../utils/scene-turn';

/** 이만큼은 보여야 움직인다. 누를 단추가 화면 밖에 있는 채로 움직이면 아무것도 보지 못한다. */
const ENOUGH = 0.6;

export function useScenePlayer({
  name,
  no,
  phase,
  round,
  tell
}: {
  readonly name: SceneName;
  readonly no: number;
  readonly phase: ScenePhase;
  readonly round: number;
  readonly tell: (event: SceneTurnEvent) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const player = useRef<ScenePlayer | null>(null);
  const seen = useEffectEvent((visible: boolean) => tell({ type: 'seen', no, seen: visible }));
  const ended = useEffectEvent(() => tell({ type: 'ended', no }));

  useEffect(() => {
    const element = stage.current;
    if (element === null) return;
    const made = createScenePlayer(element, SCENE_SCRIPTS[name], () => ended());
    player.current = made;
    const eye = new IntersectionObserver(
      // 밀린 알림이 여럿이면 마지막이 지금이다.
      (entries) => seen((entries.at(-1)?.intersectionRatio ?? 0) >= ENOUGH),
      { threshold: [0, ENOUGH] }
    );
    eye.observe(element);
    return () => {
      eye.disconnect();
      made.stop();
      player.current = null;
    };
  }, [name]);

  // 떠난 화면은 지워지지 않고 숨는다(Cache Components). 차례를 비워 두어야 돌아왔을 때 보이는 그림부터 다시 움직인다.
  const leave = useEffectEvent(() => tell({ type: 'seen', no, seen: false }));
  useEffect(() => () => leave(), []);

  useEffect(() => {
    player.current?.show(phase, round);
  }, [phase, round]);

  return stage;
}
