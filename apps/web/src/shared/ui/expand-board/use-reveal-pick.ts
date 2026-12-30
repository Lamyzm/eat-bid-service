/**
 * @module 책임: 접은 칸에서 골라 온 줄이 펼친 목록의 아래쪽에 있으면 그 줄이 보이는 자리에서 목록을 시작한다. 처음 그릴 때 한 번만 옮기고, 그 뒤의 스크롤은 사람에게
 * 맡긴다.
 */
'use client';

import { useCallback, useRef, type RefCallback } from 'react';

const PICKED = '[data-picked="true"], [aria-pressed="true"], [aria-current="true"]';
const SCROLLER = '[data-slot="tile-sheet-scroll"]';

/** 줄의 가운데가 목록의 가운데보다 얼마나 아래에 보이는지다. */
function offCenter(row: Element, room: Element): number {
  const [at, seen] = [row.getBoundingClientRect(), room.getBoundingClientRect()];
  return at.top + at.height / 2 - (seen.top + seen.height / 2);
}

/** 흰 판 안의 목록은 판이 스크롤하고, 왼쪽 자리의 목록은 스스로 스크롤한다. */
function reveal(list: HTMLElement): boolean {
  const row = list.querySelector(PICKED);
  if (row === null) return false;
  const room = list.closest<HTMLElement>(SCROLLER) ?? list;
  if (row.getBoundingClientRect().bottom <= room.getBoundingClientRect().bottom) return true;
  const away = offCenter(row, room);
  room.scrollTop += away;
  // 칸이 커지는 동안에는 줄여 그려져 있어 잰 만큼보다 덜 움직인다. 움직인 비율로 남은 거리를 마저 옮긴다.
  const rest = offCenter(row, room);
  if (rest !== away) room.scrollTop += (rest * away) / (away - rest);
  return true;
}

/** @param hasPick 접은 칸에서 고른 것이 있을 때만 옮긴다. */
export function useRevealPick(hasPick: boolean): RefCallback<HTMLElement> {
  const isDue = useRef(hasPick);
  return useCallback((list) => {
    if (list !== null && isDue.current) isDue.current = !reveal(list);
  }, []);
}
