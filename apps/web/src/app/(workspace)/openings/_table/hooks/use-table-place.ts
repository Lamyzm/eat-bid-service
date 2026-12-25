/**
 * @module 책임: 표를 어디부터 보일지 정한다. 다른 날·지역·순서의 표는 맨 위부터, 그림에 없는 공고로 건너뛰면 그 묶음부터 보인다. 넓은 창에서는 표 상자만
 * 움직이고 화면은 제자리에 둔다.
 */
'use client';

import { useEffect, useRef, type RefObject } from 'react';

import type { DayView } from '@/app/(workspace)/openings/_utils/day-view';

/**
 * @param toHidden 그림에 없는 공고로 건너뛰는 중이다.
 * @param onArrive 건너뛰기를 마쳤다. 남겨 두면 다른 화면에 다녀오거나 표가 새로 설 때 보던 자리와 초점을 다시 빼앗는다.
 */
export function useTablePlace(
  view: DayView,
  toHidden: boolean,
  onArrive: () => void
): RefObject<HTMLDivElement | null> {
  const box = useRef<HTMLDivElement>(null);
  const placed = useRef(view);

  useEffect(() => {
    if (placed.current === view) return;
    placed.current = view;
    if (box.current !== null) box.current.scrollTop = 0;
  }, [view]);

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
