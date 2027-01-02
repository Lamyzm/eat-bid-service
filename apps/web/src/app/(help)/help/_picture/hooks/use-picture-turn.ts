/**
 * @module 책임: 움직이는 그림 하나의 차례를 정한다(#1713). 그림이 거의 다 보일 때만 움직이고, 한 바퀴가 끝나면 처음부터 다시 돈다. 사람이 멈추면 그 모습으로 선다. 모습은 모두
 * CSS(`picture-motion.css`)가 갖는다.
 */
import { useEffect, useRef, useState, type AnimationEvent } from 'react';

export type PicturePhase = 'rest' | 'play' | 'hold';

/** 이만큼은 보여야 움직인다. 누를 단추가 화면 밖에 있는 채로 움직이면 아무것도 보지 못한다. */
const ENOUGH = 0.6;
/** 한 바퀴를 재는 움직임의 이름이다. `picture-motion.css`의 이름과 같아야 한다. */
const TURN = 'help-picture-turn';

export function usePictureTurn(moves: boolean) {
  const stage = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [held, setHeld] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    const element = stage.current;
    if (!moves || element === null) return;
    const eye = new IntersectionObserver(
      // 밀린 알림이 여럿이면 마지막이 지금이다.
      (entries) => setSeen((entries.at(-1)?.intersectionRatio ?? 0) >= ENOUGH),
      { threshold: [0, ENOUGH] }
    );
    eye.observe(element);
    return () => {
      eye.disconnect();
      // 떠난 화면은 지워지지 않고 숨는다(Cache Components). 돌아왔을 때 처음부터 움직이게 세워 둔다.
      setSeen(false);
    };
  }, [moves]);

  const phase: PicturePhase = !seen ? 'rest' : held ? 'hold' : 'play';
  return {
    stage,
    phase,
    held,
    /** 바퀴가 바뀌면 그림을 새로 세워 움직임을 처음부터 돌린다. */
    round,
    toggle: () => setHeld((before) => !before),
    onAnimationEnd: ({ animationName }: AnimationEvent) => {
      if (animationName === TURN) setRound((before) => before + 1);
    }
  };
}
