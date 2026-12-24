/**
 * @module 책임: 하루치 목록을 개찰 시각의 묶음으로 옮긴다. 처음에는 다음 개찰이 보이는 데까지만 내려 앞의 결과도 함께 보이고, 바늘을 돌리면 그 시간대가
 * 다 보이게 옮긴다. 어느 쪽이든 줄의 시작에서만 멈춘다.
 */
'use client';

import { type RefObject, useEffectEvent, useLayoutEffect, useRef } from 'react';

interface HourScroll {
  /** 개찰 시각마다의 묶음(`data-opening-hour`·`data-opening-time`)이 들어 있는 자리다. */
  readonly list: RefObject<HTMLDivElement | null>;
  readonly scrollToHour: (hour: number) => void;
}

/** 목록이 멈출 수 있는 자리다. 개찰 시각의 머리와 결과 줄, 기다리는 공고 줄의 시작이다. */
const STARTS = '[data-opening-time], [data-slot=collapsible], [data-waiting]';

/** 묶음이나 줄과 판 위·아래 사이의 거리다. 판을 스크롤하는 데만 쓰고 배치는 바꾸지 않는다. 표 안의 묶음은 위에 붙은 열 머리에 가리지 않게 그만큼 덜 올린다. */
function distances(scroller: Element, target: Element) {
  const view = scroller.getBoundingClientRect();
  const box = target.getBoundingClientRect();
  const columnHead = target.closest('table')?.tHead?.getBoundingClientRect().height ?? 0;
  return { top: box.top - view.top - columnHead, bottom: box.bottom - view.bottom };
}

/**
 * `wanted`만큼 내리되 줄의 시작에서 멈추는 거리다. 줄 중간에서 멈추면 학교 이름 없이 값만 보인다. 목록의 끝이라 거기까지 내려가지 못하면 닿을 수 있는 마지막
 * 줄의 시작이다.
 */
function distanceToStart(list: HTMLDivElement, scroller: Element, wanted: number): number {
  // 자리는 소수점으로 나와 같은 자리도 1px 안에서 어긋난다.
  const farthest = distances(scroller, list).bottom + 1;
  const starts = [...list.querySelectorAll(STARTS)]
    .map((each) => distances(scroller, each).top)
    .filter((start) => start <= farthest);
  return starts.find((start) => start > wanted - 1) ?? starts.at(-1) ?? 0;
}

/**
 * `nextTime`은 처음에 보일 다음 개찰의 시각(`10:30`)이다. 없으면 목록의 맨 위에서 시작한다. 같은 시간대에 결과가 나온 묶음이 있을 수 있어 시간대로 찾지
 * 않는다.
 */
export function useHourScroll(nextTime: string | null): HourScroll {
  const list = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  const showNext = useEffectEvent(() => {
    const scroller = list.current?.closest('[data-slot=tile-sheet-scroll]');
    const next = list.current?.querySelector(`[data-opening-time="${nextTime}"]`);
    if (!list.current || !scroller || !next) return;
    const { top, bottom } = distances(scroller, next);
    const needed = Math.min(top, bottom);
    if (needed > 0) scroller.scrollBy({ top: distanceToStart(list.current, scroller, needed) });
  });

  useLayoutEffect(() => {
    // 공고를 보고 뒤로 오면 홈은 떠날 때 그대로 다시 보이고 effect만 또 돈다. 보던 자리를 지키도록 처음 한 번만 옮긴다.
    if (placed.current) return;
    placed.current = true;
    showNext();
  }, []);

  return {
    list,
    scrollToHour: (hour) => {
      const scroller = list.current?.closest('[data-slot=tile-sheet-scroll]');
      const group = list.current?.querySelector(`[data-opening-hour="${hour}"]`);
      if (!list.current || !scroller || !group) return;
      const { top, bottom } = distances(scroller, group);
      // 이미 다 보이는 시간대는 눌러도 목록이 움직이지 않는다. 앞의 이동이 끝나지 않았으면 지금 자리에 세운다.
      const distance = top >= -1 && bottom <= 1 ? 0 : distanceToStart(list.current, scroller, top);
      scroller.scrollTo({ top: scroller.scrollTop + distance, behavior: 'smooth' });
    }
  };
}
