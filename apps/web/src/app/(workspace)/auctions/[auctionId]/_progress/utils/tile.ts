/** @module 책임: 명단이 나오기 전 첫 칸의 주소 이름과 색, 그 위에 서는 흰 단추의 모습을 정한다. 명단이 나온 뒤의 칸과 같은 자리라 이름이 같다. */
export const PROGRESS_TILE = { id: 'roster', tone: 'blue' } as const;

/** 파란 바탕 위의 흰 단추다. 크기(`--act-*`)는 서는 자리가 정한다. */
export const ON_TILE =
  'h-(--act-height) min-w-(--act-width) shrink-0 rounded-chip bg-tile-ink px-2.5 text-table font-bold text-tile-ground hover:bg-(--eb-tile-blue-sub) focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-tile-ink';
