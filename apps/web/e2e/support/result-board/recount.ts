/**
 * 결과 펼침판의 숫자를 원천 줄에서 다시 센다. 가짜 응답을 만드는 `span.ts`를 부르지 않고 규칙을 여기서 따로 적었다 — 같은 함수로 세면 세는 법이 틀려도 화면과
 * 늘 맞는다. 낙찰·놓침·업체 순위를 세는 규칙은 홈 시험의 `home/recount.ts`와 같은 정의라 그것을 쓴다.
 */
import { recountMethod, recountWinners, type RecountMethod } from '../home/recount';
import type { SourceAuction } from '../home/source';

export const inSpan = (auctions: readonly SourceAuction[], prefix: string) =>
  auctions.filter(({ day }) => day.startsWith(prefix));

const NEAR_LIMIT = 1_000;

function resultOf(auction: SourceAuction): 'won' | 'above' | 'below' | null {
  if (auction.stage !== 'awarded') return null;
  const valid = auction.bids.map(({ rate }) => rate).filter((rate) => rate >= auction.floor);
  if (valid.length === 0) return 'below';
  return Math.min(...valid) < auction.rival.rate ? 'won' : 'above';
}

/** 낙찰은 건수, 비율의 분모는 개찰해 결과가 나온 공고 수다. */
export function recountSpan(auctions: readonly SourceAuction[]) {
  const counts = { won: 0, above: 0, below: 0 };
  let near = 0;
  for (const auction of auctions) {
    const result = resultOf(auction);
    if (result === null) continue;
    counts[result] += 1;
    if (
      result === 'above' &&
      auction.bids.some(
        ({ rate }) => rate >= auction.rival.rate && rate - auction.rival.rate <= NEAR_LIMIT
      )
    )
      near += 1;
  }
  return { ...counts, near };
}

export function recountReplay(auctions: readonly SourceAuction[], method: RecountMethod) {
  const { compared, mine, won, missedWon } = recountMethod(auctions, method);
  return { compared, won, replayOnly: missedWon, mineOnly: mine - (won - missedWon) };
}

export const topWinner = (auctions: readonly SourceAuction[]) => recountWinners(auctions)[0]!;
