/**
 * @module 책임: 공고 상세로 가는 주소(숫자 공고 ID, 고른 공고지역, 고른 사업장)를 만든다. 오늘 공고 줄·학교 공고 줄·상세의 지역 고르기·결과의
 * 공고 줄이 같은 주소를 쓴다.
 *
 * 주소의 식별자는 내부 숫자 ID다(AGENTS 2). 사업장은 읽는 쪽 parser와 같은 `biz`에 싣는다. 첫 지역과 사업장 전체는 기본값이라 주소에서 뺀다 — 같은 화면이 두 주소를 갖지 않게 한다.
 */
export type AuctionRoute = `/auctions/${string}` | `/auctions/${string}?${string}`;

export interface AuctionRouteInput {
  readonly auctionId: string;
  /** 고른 공고지역 코드값 id다. 없거나 `null`이면 기본 지역이라 주소에서 뺀다. 참가제한지역 id가 아니다(AGENTS 6). */
  readonly area?: string | null;
  /** 앞 화면에서 고른 사업장이다. 비면 상세가 스스로 기준 사업장을 정한다. */
  readonly businessIds?: readonly string[];
}

export function buildAuctionRoute({
  auctionId,
  area = null,
  businessIds = []
}: AuctionRouteInput): AuctionRoute {
  const path = `/auctions/${encodeURIComponent(auctionId)}` as const;
  const params = new URLSearchParams();
  if (area !== null) params.set('area', area);
  if (businessIds.length > 0) params.set('biz', businessIds.join(','));
  const query = params.toString();
  return query === '' ? path : `${path}?${query}`;
}
