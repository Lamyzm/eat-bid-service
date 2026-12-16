/**
 * @module 책임: 어느 화면에서나 Ctrl K(맥은 ⌘K)를 받아 머리 찾기 칸을 부르는 한 가지 글쇠를 소유한다. 가운데 명령 창은 걷었다(#997 안 2).
 */
import { useEffect, useEffectEvent } from 'react';

export function useSearchShortcut(onShortcut: () => void): void {
  const handle = useEffectEvent(onShortcut);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== 'k' ||
        (!event.metaKey && !event.ctrlKey) ||
        event.altKey ||
        event.shiftKey
      )
        return;
      event.preventDefault();
      handle();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
