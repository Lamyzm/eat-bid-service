/** @module 책임: 표에서 공고 하나의 행을 찾아 그 자리를 다시 보기가 넓어지기 시작하는 막으로 바꾼다. 행이 보이지 않으면 무대 가운데의 띠에서 연다. */
import type { Curtain } from '@/app/(workspace)/openings/_utils/curtain';

const ROOT_REM = 16;
/** 배율 1에서의 px다. 단추 줄과 표 머리에 가린 행은 보이지 않는 것으로 본다. */
const COVERED = 60;
const CORNER = 8;
const BAND = { across: 0.8, height: 40 };

const rowOf = (box: HTMLElement, auctionId: string): HTMLElement | null =>
  box.querySelector<HTMLElement>(`[data-auction='${CSS.escape(auctionId)}']`);

export function rowCurtain(box: HTMLElement, auctionId: string): Curtain | null {
  const stage = box.closest('[data-slot=day-stage]')?.getBoundingClientRect();
  if (stage === undefined) return null;
  const unit = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / ROOT_REM;
  const row = rowOf(box, auctionId)?.getBoundingClientRect();
  const seen =
    row !== undefined && row.top > stage.top + COVERED * unit && row.bottom < stage.bottom;
  const lane = seen
    ? { x: row.left - stage.left, y: row.top - stage.top, width: row.width, height: row.height }
    : {
        x: (stage.width * (1 - BAND.across)) / 2,
        y: (stage.height - BAND.height * unit) / 2,
        width: stage.width * BAND.across,
        height: BAND.height * unit
      };
  return { lane: { ...lane, radius: CORNER * unit }, day: null };
}

export function revealRow(box: HTMLElement, auctionId: string): void {
  rowOf(box, auctionId)?.scrollIntoView({ block: 'nearest' });
}

export function focusRow(box: HTMLElement, auctionId: string): void {
  rowOf(box, auctionId)?.querySelector('a')?.focus({ preventScroll: true });
}
