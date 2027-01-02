/** @module 책임: 큰 찾기가 위 머리 뒤로 지나갔는지 지켜본다. 지나가면 머리의 작은 찾기가 그 일을 이어받는다. */
import { useEffect, useRef, useState } from 'react';

/** 도움말 머리의 높이다(`help-bar.css`). 머리에 가려진 만큼은 보이지 않는 것으로 친다. */
const UNDER_BAR = '-84px 0px 0px';

export function usePassed() {
  const box = useRef<HTMLElement>(null);
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    const element = box.current;
    if (element === null) return;
    const eye = new IntersectionObserver(
      (entries) => setPassed(entries.at(-1)?.isIntersecting === false),
      { rootMargin: UNDER_BAR }
    );
    eye.observe(element);
    return () => eye.disconnect();
  }, []);
  return { box, passed };
}
