/**
 * @module 책임: 화면의 기준이 될 사업장 한 곳을 고른다. 주소가 고른 곳이 있으면 그 안에서, 없으면 내 사업장 모두에서 이 공고의 등수가 가장 앞선 사업장, 하한미달로라도
 * 넣은 사업장, 명단에서 찾은 첫 사업장 차례다. 서버의 첫 읽기와 브라우저가 같은 규칙을 써야 두 번 읽지 않는다.
 */
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import type { OwnBusiness } from './names';
import { ownRowIn, type RosterRow } from './roster';

type OpenedRow = Extract<MyAuctionOutcomeV1Response, { state: 'opened' }>['rows'][number];

/**
 * 이 공고에서 센 등수다. 명단을 읽었으면 칸과 같은 등수만 쓴다. 읽기 전에는 원천의 순위를 쓰는데, 원천은 하한미달 줄에도 순위를 적으므로 하한 이상인 것을 아는
 * 사업장만 쓴다.
 */
export function rankedPlace(row: OpenedRow, rows: readonly RosterRow[] | null): number | null {
  if (rows !== null) return ownRowIn(rows, row.businessId)?.place ?? null;
  return row.result === 'won' || row.result === 'above-floor' ? (row.rank?.rank ?? null) : null;
}

/** 등수가 앞설수록 작다. 넣지 않았으면 null이다. */
function orderOf(row: OpenedRow): number | null {
  const place = rankedPlace(row, null);
  if (place !== null) return place;
  return row.bid === null ? null : Number.MAX_SAFE_INTEGER;
}

/** 명단이 나오기 전에는 확장이 넣은 값을 읽어 온 사업장만 안다. */
function enteredBefore(outcome: MyAuctionOutcomeV1Response): readonly string[] {
  return outcome.state === 'opened'
    ? []
    : (outcome.beforeOpening?.rows ?? []).flatMap(({ bid, businessId }) =>
        bid === null ? [] : [businessId]
      );
}

export function standingOf(
  businesses: readonly OwnBusiness[],
  /** 결과에서 여러 곳을 골라 왔으면 그 공고에 넣은 곳이 서야 한다. 내 사업장이 아닌 번호는 고르지 않은 것과 같다. */
  picked: readonly string[],
  outcome: MyAuctionOutcomeV1Response | null
): OwnBusiness | null {
  const chosen = businesses.filter(({ businessId }) => picked.includes(businessId));
  const among = chosen.length === 0 ? businesses : chosen;
  const [best] = (outcome?.state === 'opened' ? outcome.rows : [])
    .flatMap((row) => {
      const order = orderOf(row);
      return order === null || !among.some(({ businessId }) => businessId === row.businessId)
        ? []
        : [{ businessId: row.businessId, order }];
    })
    .toSorted((left, right) => left.order - right.order);
  const entered = new Set(outcome === null ? [] : enteredBefore(outcome));
  return (
    among.find((business) => business.businessId === best?.businessId) ??
    among.find((business) => entered.has(business.businessId)) ??
    among.find((business) => business.supplierPartyId !== null) ??
    among[0] ??
    null
  );
}

/** 이름 옆에 붙는 결과다. 명단이 나오기 전에는 넣은 것을 아는 사업장에만 붙는다. 모르는 것을 안 넣었다고 말하지 않는다. */
export function resultTextOf(
  outcome: MyAuctionOutcomeV1Response,
  businessId: string,
  rows: readonly RosterRow[] | null
): { readonly text: string; readonly placed: boolean } | null {
  if (outcome.state !== 'opened')
    return enteredBefore(outcome).includes(businessId) ? { text: '넣음', placed: true } : null;
  const row = outcome.rows.find((entry) => entry.businessId === businessId);
  if (row === undefined) return null;
  if (row.result === 'below-floor') return { text: '하한미달', placed: false };
  const place = rankedPlace(row, rows);
  if (place !== null) return { text: `${place}등`, placed: true };
  if (row.result === 'not-bid') return { text: '안 넣음', placed: false };
  return null;
}
