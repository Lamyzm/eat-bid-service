/**
 * @module 책임: 명단 줄과 eatbid 값을 돋보기와 점 띠에 세울 점으로 바꾼다. 낙찰, 기준 사업장, eatbid 값, 다른 내 사업장, 그 밖의 차례로 이름표를 먼저 갖는다.
 */
import type { SelectableValueMethod } from '@eatbid/contracts/api/v1/me';

import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';

import {
  NATIONAL_NAME,
  type NoticeValues
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import {
  LOOKS,
  recommendedLook,
  type PlotLook
} from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';

/** 이름표를 갖는 차례다. 작을수록 먼저다. */
export const SPOT_ORDER = { won: 0, mine: 1, eatbid: 2, own: 3, other: 4 } as const;
export type SpotKind = keyof typeof SPOT_ORDER;

export interface Spot {
  readonly key: string;
  readonly kind: SpotKind;
  readonly name: string;
  readonly rate: Rate;
  readonly look: PlotLook;
}

/** 이 공고에서 견줄 eatbid 값이다. 넣은 사업장은 `eatbid 추천`, 넣지 않은 사업장은 전국 값이다. */
export interface Reference {
  readonly source: 'eatbid' | 'national';
  readonly name: string;
  /** 이 공고의 달에 추천과 같은 방식이다. */
  readonly method: SelectableValueMethod | null;
  readonly rate: Rate;
  readonly look: PlotLook;
  /** 전국 값은 서버가 원 금액을 주지 않는다. */
  readonly amount: string | null;
}

export function referenceOf(values: NoticeValues): Reference | null {
  if (values.picked !== null)
    return {
      source: 'eatbid',
      name: RECOMMENDED_NAME,
      method: values.picked.same,
      rate: values.picked.rate,
      look: recommendedLook(values.picked.same),
      amount: values.picked.amount
    };
  if (values.national !== null)
    return {
      source: 'national',
      name: NATIONAL_NAME,
      method: null,
      rate: values.national,
      look: LOOKS.national,
      amount: null
    };
  return null;
}

function kindOf(row: RosterRow, standingId: string | null): Exclude<SpotKind, 'eatbid'> {
  if (row.won) return 'won';
  if (row.businessId === null) return 'other';
  return row.businessId === standingId ? 'mine' : 'own';
}

const SPOT_LOOK = {
  won: LOOKS.won,
  mine: LOOKS.mine,
  own: LOOKS.own,
  other: LOOKS.crowd
} as const;

export function spotsOf(
  rows: readonly RosterRow[],
  standingId: string | null,
  reference: Reference | null
): readonly Spot[] {
  const spots = rows.map((row): Spot => {
    const kind = kindOf(row, standingId);
    return { key: row.key, kind, name: row.name, rate: row.rate, look: SPOT_LOOK[kind] };
  });
  return reference === null ? spots : [...spots, { key: 'eatbid', kind: 'eatbid', ...reference }];
}
