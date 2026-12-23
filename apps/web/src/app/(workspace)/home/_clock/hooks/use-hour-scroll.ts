/**
 * @module 책임: 하루치 목록을 고른 시간대로 옮긴다. 펼치면 다음 개찰이 보이는 데까지만 내려 앞의 결과도 함께 보이고, 바늘을 돌리면 그 시간대를 맨 위로 올린다.
 */
'use client';

import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

interface HourScroll {
  /** 시간대 묶음(`data-opening-hour`)이 들어 있는 자리다. */
  readonly list: RefObject<HTMLDivElement | null>;
  readonly scrollToHour: (hour: number) => void;
}

/** 시간대의 첫 묶음과 판 위·아래 사이의 거리다. 판을 스크롤하는 데만 쓰고 배치는 바꾸지 않는다. 표 안의 묶음은 위에 붙은 열 머리에 가리지 않게 그만큼 덜 올린다. */
function distances(list: HTMLDivElement | null, hour: number) {
  const scroller = list?.closest('[data-slot=tile-sheet-scroll]');
  const group = list?.querySelector(`[data-opening-hour="${hour}"]`);
  if (!scroller || !group) return null;
  const view = scroller.getBoundingClientRect();
  const box = group.getBoundingClientRect();
  const columnHead = group.closest('table')?.tHead?.getBoundingClientRect().height ?? 0;
  return { scroller, top: box.top - view.top - columnHead, bottom: box.bottom - view.bottom };
}

/** `nextHour`는 펼칠 때 보여 줄 다음 개찰의 시간대다. 없으면 목록의 맨 위에서 시작한다. */
export function useHourScroll(nextHour: number | null): HourScroll {
  const list = useRef<HTMLDivElement>(null);
  const [first] = useState(nextHour);

  useLayoutEffect(() => {
    const place = first === null ? null : distances(list.current, first);
    place?.scroller.scrollBy({ top: Math.max(0, Math.min(place.top, place.bottom)) });
  }, [first]);

  return {
    list,
    scrollToHour: (hour) => {
      const place = distances(list.current, hour);
      // 앞의 이동이 끝나지 않았어도 지금 자리에서 다시 잰 값이라 고른 시간대에 정확히 선다.
      place?.scroller.scrollTo({
        top: place.scroller.scrollTop + place.top,
        behavior: 'smooth'
      });
    }
  };
}
