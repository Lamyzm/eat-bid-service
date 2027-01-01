/**
 * @module 책임: 도움말을 보는 중에 누른 `/help` 링크(로고 옆 `도움말`)를 주소 이동 대신 첫 화면 고르기로 받는다.
 *
 * 그 링크는 `/help#<이름>`에서 `#` 뒤만 지운다. Next는 그 이동을 `hashchange`로도 `popstate`로도 알리지 않아서, 두면 주소만 바뀌고
 * 읽던 글이 그대로 남는다. Navigation API가 있는 브라우저는 `useHelpHash`가 주소를 따라가지만, 없는 브라우저와 적은 글 지우기·초점·스크롤에는 이
 * 가로채기가 필요하다.
 */
import { useEffect, useEffectEvent } from 'react';

import { opensHere } from '../utils/opens-here';

export function useHelpLink(onPick: () => void) {
  const pick = useEffectEvent(onPick);
  useEffect(() => {
    function onClick(event: MouseEvent) {
      const pressed = event.target instanceof Element ? event.target.closest('a') : null;
      if (pressed?.getAttribute('href') !== '/help' || !opensHere(event)) return;
      event.preventDefault();
      pick();
    }
    // Next의 Link보다 먼저 받아야 그 이동을 막는다.
    document.addEventListener('click', onClick, { capture: true });
    return () => document.removeEventListener('click', onClick, { capture: true });
  }, []);
}
