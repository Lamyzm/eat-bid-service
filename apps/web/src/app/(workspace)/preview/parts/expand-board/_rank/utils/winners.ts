/** @module 책임: `낙찰 1위 업체` 칸의 표본 — 내가 넣은 공고에서 낙찰받은 업체와 건수 — 을 시안 값으로 둔다. */
export interface Winner {
  readonly rank: number;
  readonly name: string;
  readonly count: number;
  readonly mine?: boolean;
}

export const TOP_WINNER: Winner = { rank: 1, name: '나래푸드', count: 23 };

export const OTHER_WINNERS: readonly Winner[] = [
  { rank: 2, name: '아람푸드', count: 21 },
  { rank: 3, name: '온새미', count: 20 },
  { rank: 3, name: '솔푸드', count: 20 },
  { rank: 3, name: '해담푸드', count: 20 },
  { rank: 6, name: '다솜푸드', count: 19 },
  { rank: 7, name: '하늘푸드', count: 18 },
  { rank: 7, name: '한결푸드', count: 18 }
];

export const MY_RANK: Winner = { rank: 24, name: '새봄푸드', count: 14, mine: true };

export const winnerLabel = ({ rank, name }: Winner) => `${rank}위 ${name}`;
