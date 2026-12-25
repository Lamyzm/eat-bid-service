/**
 * @module 책임: 공고 응답에서 상세 화면이 되풀이해 쓰는 사실(학교, 품목, 시각, 기초금액, 하한율, 지역, 재공고)만 골라 브라우저로 넘길 꼴로 만든다. 모르는 것은
 * null로 두고 지어내지 않는다.
 */
import {
  AUCTION_ITEM_ATOMS,
  type AuctionItemAtom,
  type AuctionV1Response
} from '@eatbid/contracts/api/v1/auctions';

export interface NoticeRegion {
  readonly codeValueId: string;
  readonly name: string;
}

export interface Notice {
  readonly auctionId: string;
  /** eaT가 공고에 붙인 번호다. 확장이 eaT에서 이 공고를 여는 데만 쓴다. */
  readonly externalBidId: string;
  readonly displayBidNo: string | null;
  readonly title: string;
  readonly organizationId: string | null;
  readonly school: string | null;
  /** 품목 글 그대로다. 없으면 품목을 모르는 공고다. */
  readonly itemLabel: string | null;
  readonly items: readonly AuctionItemAtom[];
  readonly openedAt: string | null;
  readonly deadlineAt: string | null;
  readonly baseAmount: string;
  readonly plannedAmount: string | null;
  /** 하한율(예정가격 대비 %)이다. */
  readonly floorRate: string | null;
  readonly awardMethodId: string | null;
  readonly sido: NoticeRegion | null;
  readonly sigungu: NoticeRegion | null;
  readonly rebid: { readonly auctionId: string } | null;
}

const ATOMS: ReadonlySet<string> = new Set(AUCTION_ITEM_ATOMS);

function atomsOf(label: string | null): readonly AuctionItemAtom[] {
  if (label === null) return [];
  return label
    .split(',')
    .map((part) => part.trim())
    .filter((part): part is AuctionItemAtom => ATOMS.has(part));
}

/** 이름을 모르는 지역은 화면에 부를 말이 없어 없는 것으로 둔다. */
function regionOf(
  region: { readonly codeValueId: string; readonly label: string | null } | null | undefined
): NoticeRegion | null {
  return region == null || region.label === null
    ? null
    : { codeValueId: region.codeValueId, name: region.label };
}

export function noticeOf(auction: AuctionV1Response): Notice {
  const { identity, organization, schedule, pricing, terms, location, classification } = auction;
  const itemLabel = classification?.itemLabel ?? null;
  return {
    auctionId: identity.auctionId,
    externalBidId: identity.externalBidId,
    displayBidNo: identity.displayBidNumber,
    title: identity.title,
    organizationId: organization?.organizationId ?? null,
    school: organization?.name ?? null,
    itemLabel,
    items: atomsOf(itemLabel),
    openedAt: schedule.openedAt,
    deadlineAt: schedule.deadlineAt,
    baseAmount: pricing.baseAmount.amount,
    plannedAmount: pricing.plannedAmount?.amount ?? null,
    floorRate: terms?.floorRate?.value ?? null,
    awardMethodId: terms?.awardMethod?.codeValueId ?? null,
    sido: regionOf(location?.sido),
    sigungu: regionOf(location?.sigungu),
    rebid: auction.rebid ? { auctionId: auction.rebid.auctionId } : null
  };
}

/** 품목을 부르는 말이다. 품목이 여럿이면 앞의 것과 나머지 수를 쓰고, 모르면 null이다. */
export function itemNameOf(items: readonly string[]): string | null {
  const [first, ...rest] = items;
  if (first === undefined) return null;
  return rest.length === 0 ? first : `${first} 외 ${rest.length}개`;
}

/** 품목을 모르면 `공고`라고만 부르는 자리에 쓴다. */
export function itemText(items: readonly string[]): string {
  return itemNameOf(items) ?? '공고';
}
