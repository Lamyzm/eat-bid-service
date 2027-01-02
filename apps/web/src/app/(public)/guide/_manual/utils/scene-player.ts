/**
 * @module 책임: 장면 하나의 움직임을 브라우저의 Web Animations로 만들어 움직이고 멈추고 첫 장면으로 되돌린다(#1633). 영상 파일 대신 화면의 조각을
 * 움직이므로 글자가 흐려지지 않고 내려받을 것이 없다. 폭에 따라 달라지는 자리는 CSS 변수라 창을 바꿔도 다시 만들지 않는다.
 */
import type { SceneScript } from './scene-scripts';
import { keyframesOf } from './scene-track';
import type { ScenePhase } from './scene-turn';

export interface ScenePlayer {
  /** `round`가 그대로면 멈춘 자리에서 잇고, 바뀌었으면 처음부터 움직인다. */
  readonly show: (phase: ScenePhase, round: number) => void;
  /** 만든 움직임을 모두 걷는다. */
  readonly stop: () => void;
}

export function createScenePlayer(
  stage: HTMLElement,
  { seconds, tracks }: SceneScript,
  onEnd: () => void
): ScenePlayer {
  const runs = tracks.map(({ part, moments }) => {
    const target = stage.querySelector(`[data-part='${part}']`);
    if (target === null) throw new Error(`장면에 없는 조각: ${part}`);
    const run = target.animate(keyframesOf(moments, seconds), {
      duration: seconds * 1000,
      fill: 'both'
    });
    run.pause();
    return run;
  });
  const [lead] = runs;
  if (lead !== undefined) lead.onfinish = onEnd;

  let shown = 0;
  return {
    show: (phase, round) => {
      for (const run of runs) {
        if (phase === 'play') run.play();
        else run.pause();
        if (phase === 'rest' || round !== shown) run.currentTime = 0;
      }
      shown = round;
    },
    stop: () => runs.forEach((run) => run.cancel())
  };
}
