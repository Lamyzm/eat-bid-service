/**
 * @module 책임: 공고 상세로 가는 주소(숫자 공고 ID와 고른 공고지역)를 만든다. 오늘 공고 줄·학교 공고 줄·상세의 지역 고르기가 같은
 * 주소를 쓴다.
 *
 * 주소의 식별자는 공고의 내부 숫자 ID다(AGENTS 2). 첫 지역은 기본값이라 주소에서 뺀다 — 같은 화면이 두 주소를 갖지 않게 한다.
 */
export type AuctionRoute = `/auctions/${string}` | `/auctions/${string}?${string}`;

export interface AuctionRouteInput {
  readonly auctionId: string;
  /** 고른 공고지역 코드값 id다. 없거나 `null`이면 기본 지역이라 주소에서 뺀다. 참가제한지역 id가 아니다(AGENTS 6). */
  readonly area?: string | null;
}

export function buildAuctionRoute(input: AuctionRouteInput): AuctionRoute {
  const path = `/auctions/${encodeURIComponent(input.auctionId)}` as const;
  if (input.area === undefined || input.area === null) return path;
  return `${path}?${new URLSearchParams({ area: input.area }).toString()}`;
}
