/** @module 책임: `eatbid 값이었다면 낙찰` 칸의 표본 — 값 방식마다 낙찰 건수 — 을 시안 값으로 둔다. */
export const MODEL_WINS = [
  { key: 'mine', name: '청솔푸드', wins: 0, mine: true },
  { key: 'k2', name: 'K2', wins: 1, mine: false },
  { key: 'b0', name: 'B0', wins: 1, mine: false },
  { key: 'v6', name: 'V6', wins: 1, mine: false }
] as const;
