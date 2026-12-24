/**
 * @module 책임: 화면의 기준이 될 사업장 한 곳을 고른다. 주소가 고른 곳이 먼저이고, 없으면 이 공고에서 등수가 가장 앞선 사업장, 하한미달로라도 넣은 사업장, 명단에서
 * 찾은 첫 사업장 차례다. 서버의 첫 읽기와 브라우저가 같은 규칙을 써야 두 번 읽지 않는다.
 */
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import type { OwnBusiness } from './names';

type OpenedRow = Extract<MyAuctionOutcomeV1Response, { state: 'opened' }>['rows'][number];

/** 등수가 앞설수록 작다. 넣지 않았으면 null이다. */
function orderOf(row: OpenedRow): number | null {
  if (row.rank !== null) return row.rank.rank;
  return row.bid === null ? null : Number.MAX_SAFE_INTEGER;
}

export function standingOf(
  businesses: readonly OwnBusiness[],
  picked: readonly string[],
  outcome: MyAuctionOutcomeV1Response | null
): OwnBusiness | null {
  const chosen = businesses.find((business) => business.businessId === picked[0]);
  if (chosen !== undefined) return chosen;
  const [best] = (outcome?.state === 'opened' ? outcome.rows : [])
    .flatMap((row) => {
      const order = orderOf(row);
      return order === null ? [] : [{ businessId: row.businessId, order }];
    })
    .toSorted((left, right) => left.order - right.order);
  return (
    businesses.find((business) => business.businessId === best?.businessId) ??
    businesses.find((business) => business.supplierPartyId !== null) ??
    businesses[0] ??
    null
  );
}

/** 이름 옆에 붙는 결과다. 명단이 나오기 전에는 없다. */
export function resultTextOf(
  outcome: MyAuctionOutcomeV1Response,
  businessId: string
): { readonly text: string; readonly placed: boolean } | null {
  if (outcome.state !== 'opened') return null;
  const row = outcome.rows.find((entry) => entry.businessId === businessId);
  if (row === undefined) return null;
  if (row.rank !== null) return { text: `${row.rank.rank}등`, placed: true };
  if (row.result === 'below-floor') return { text: '하한미달', placed: false };
  if (row.result === 'not-bid') return { text: '안 넣음', placed: false };
  return null;
}
