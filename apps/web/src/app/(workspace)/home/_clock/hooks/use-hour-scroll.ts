/**
 * @module 책임: 하루치 목록을 개찰 시각의 묶음으로 옮긴다. 펼치거나 사업장을 바꾸면 다음 개찰이 보이는 데까지만 내려 앞의 결과도 함께 보이고, 바늘을 돌리면
 * 그 시간대를 맨 위로 올린다.
 */
'use client';

import { type RefObject, useEffectEvent, useLayoutEffect, useRef } from 'react';

interface HourScroll {
  /** 개찰 시각마다의 묶음(`data-opening-hour`·`data-opening-time`)이 들어 있는 자리다. */
  readonly list: RefObject<HTMLDivElement | null>;
  readonly scrollToHour: (hour: number) => void;
}

/** 목록이 멈출 수 있는 자리다. 개찰 시각의 머리와 결과 줄의 시작이다. */
const STARTS = '[data-opening-time], [data-slot=collapsible]';

/** 묶음이나 줄과 판 위·아래 사이의 거리다. 판을 스크롤하는 데만 쓰고 배치는 바꾸지 않는다. 표 안의 묶음은 위에 붙은 열 머리에 가리지 않게 그만큼 덜 올린다. */
function distances(scroller: Element, target: Element) {
  const view = scroller.getBoundingClientRect();
  const box = target.getBoundingClientRect();
  const columnHead = target.closest('table')?.tHead?.getBoundingClientRect().height ?? 0;
  return { top: box.top - view.top - columnHead, bottom: box.bottom - view.bottom };
}

/** 다음 개찰의 묶음이 다 보이게 내릴 거리다. 줄 중간에서 멈추면 학교 이름 없이 값만 보이므로 그 아래 첫 줄의 시작까지 더 내린다. */
function distanceToShow(list: HTMLDivElement, scroller: Element, group: Element): number {
  const { top, bottom } = distances(scroller, group);
  const needed = Math.min(top, bottom);
  if (needed <= 0) return 0;
  const starts = [...list.querySelectorAll(STARTS)].map((each) => distances(scroller, each).top);
  // 자리는 소수점으로 나와 같은 자리도 1px 안에서 어긋난다.
  return starts.find((start) => start > needed - 1) ?? needed;
}

export function useHourScroll({
  nextTime,
  day
}: {
  /** 처음에 보일 다음 개찰의 시각(`10:30`)이다. 없으면 목록의 맨 위에서 시작한다. 같은 시간대에 결과가 나온 묶음이 있을 수 있어 시간대로 찾지 않는다. */
  readonly nextTime: string | null;
  /** 누구의 하루인가다. 바뀌면 목록이 다른 공고라 처음 자리로 돌아간다. */
  readonly day: string;
}): HourScroll {
  const list = useRef<HTMLDivElement>(null);
  const showNext = useEffectEvent(() => {
    const scroller = list.current?.closest('[data-slot=tile-sheet-scroll]');
    scroller?.scrollTo({ top: 0 });
    const next = list.current?.querySelector(`[data-opening-time="${nextTime}"]`);
    if (list.current && scroller && next)
      scroller.scrollBy({ top: distanceToShow(list.current, scroller, next) });
  });

  useLayoutEffect(() => showNext(), [day]);

  return {
    list,
    scrollToHour: (hour) => {
      const scroller = list.current?.closest('[data-slot=tile-sheet-scroll]');
      const group = list.current?.querySelector(`[data-opening-hour="${hour}"]`);
      if (!scroller || !group) return;
      // 앞의 이동이 끝나지 않았어도 지금 자리에서 다시 잰 값이라 고른 시간대에 정확히 선다.
      const { top } = distances(scroller, group);
      scroller.scrollTo({ top: scroller.scrollTop + top, behavior: 'smooth' });
    }
  };
}
