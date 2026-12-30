/**
 * @module 책임: 표를 어디부터 보일지 정한다. 그림에 없는 공고로 건너뛰면 그 묶음부터, 공고를 보고 돌아오면 보던 자리와 초점부터 돌려준다. 다른 날·지역·순서의
 * 표는 새로 서므로 맨 위부터다. 넓은 창에서는 표 상자만 움직이고 화면은 제자리에 둔다.
 */
'use client';

import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * @param toHidden 그림에 없는 공고로 건너뛰는 중이다.
 * @param onArrive 건너뛰기를 마쳤다. 남겨 두면 다른 화면에 다녀오거나 표가 새로 설 때 보던 자리와 초점을 다시 빼앗는다.
 */
export function useTablePlace(
  toHidden: boolean,
  onArrive: () => void
): RefObject<HTMLDivElement | null> {
  const box = useRef<HTMLDivElement>(null);
  const left = useRef<{ readonly top: number; readonly focused: Element | null }>({
    top: 0,
    focused: null
  });

  // 떠난 화면은 자리가 없어(`display: none`) 브라우저가 상자의 스크롤과 초점을 버린다. 떠날 때 적어 두었다가 돌아오면 되돌린다.
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    const { top, focused } = left.current;
    element.scrollTop = top;
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
    return () => {
      const active = document.activeElement;
      left.current = {
        top: element.scrollTop,
        focused: element.contains(active) ? active : null
      };
    };
  }, []);

  useEffect(() => {
    if (!toHidden || box.current === null) return;
    const title = box.current.querySelector<HTMLElement>('[data-hidden-title]');
    if (title !== null) {
      showTitle(box.current, title);
      title.focus({ preventScroll: true });
    }
    onArrive();
  }, [toHidden, onArrive]);

  return box;
}

function showTitle(box: HTMLElement, title: HTMLElement): void {
  // 휴대폰의 표는 화면과 함께 흘러 스스로 스크롤하지 않는다.
  if (getComputedStyle(box).overflowY !== 'auto') {
    title.scrollIntoView({ block: 'start' });
    return;
  }
  // 표 머리는 상자 위에 붙어 있다. 묶음 이름이 그 바로 아래에 서게 한다.
  const head = box.querySelector('thead');
  if (head !== null)
    box.scrollTop += title.getBoundingClientRect().top - head.getBoundingClientRect().bottom;
}
