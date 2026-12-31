/**
 * @module 책임: 최근 1년 동안 넣은 지역과 품목에서 공고 목록의 처음 거름을 정하는 순수 규칙을 소유한다(PDR-0042, #1556).
 *
 * 공고 목록 화면(web `entities/open-notice`)이 처음 열릴 때와 같은 규칙이다. 다르면 같은 날의 `오늘 넣을 공고` 건수가 패널과 사이트에서 달라진다. web의
 * 규칙이 바뀌면 이 규칙도 함께 바꾼다.
 */
import { AUCTION_ITEM_ATOMS, maxEligibilityAreaSelection, type AuctionItemAtom } from "@eatbid/contracts";

interface AreaRef {
  readonly codeValueId: bigint;
  readonly code: string;
}

export interface RecentNoticeScope {
  /** 거르는 참가제한지역이다. 넣은 기록이 없으면 null이고 전국이다. */
  readonly areaIds: readonly bigint[] | null;
  /** 거르는 품목이다. 모든 품목이면 null이다. 거를 때도 품목을 모르는 공고는 함께 낸다. */
  readonly items: readonly AuctionItemAtom[] | null;
}

/** 조회가 받는 지역 수에서 함께 켤 시도 전체의 자리를 뺀 것이다. */
const MOST_RECENT_AREAS = maxEligibilityAreaSelection - 20;
/** 이 코드 체계는 앞 두 자리가 시도이고 `앞 두 자리 + 000`이 그 시도 전체다. */
const SIDO_CODE_LENGTH = 2;
const sidoOf = ({ code }: AreaRef) => code.slice(0, SIDO_CODE_LENGTH);

/** @param recent 많이 넣은 지역부터다. @param wholeSidos 시도마다의 `전체` 제한이다. 시군구에 넣는 업체는 그 시도 전체 제한 공고에도 넣을 수 있다. */
export function recentNoticeScope(
  recent: { readonly areas: readonly AreaRef[]; readonly items: readonly AuctionItemAtom[] },
  wholeSidos: readonly AreaRef[],
): RecentNoticeScope {
  const picked = recent.areas.slice(0, MOST_RECENT_AREAS);
  const sidos = new Set(picked.map(sidoOf));
  const areaIds = new Set([...picked, ...wholeSidos.filter((area) => sidos.has(sidoOf(area)))].map((area) => area.codeValueId));
  const everyItem = recent.items.length === 0 || recent.items.length === AUCTION_ITEM_ATOMS.length;
  return { areaIds: areaIds.size === 0 ? null : [...areaIds], items: everyItem ? null : recent.items };
}
