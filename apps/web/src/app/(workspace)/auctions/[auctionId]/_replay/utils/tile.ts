/** @module 책임: `최근 1년` 칸의 주소 이름, 제목, 색을 정한다. */
export const REPLAY_TILE = { id: 'rec', title: '최근 1년', tone: 'teal' } as const;

/** 읽은 뒤의 제목이다. 등록한 사업장이 없으면 사업장 이름 없이 선다. */
export function replayTitle(name: string | null): string {
  return name === null ? REPLAY_TILE.title : `${name} ${REPLAY_TILE.title}`;
}

/** 칸 제목이 말하지 않으므로 숫자의 이름이 `eatbid 값이었다면`까지 말한다. */
export const REPLAY_NAME = 'eatbid 값이었다면';
