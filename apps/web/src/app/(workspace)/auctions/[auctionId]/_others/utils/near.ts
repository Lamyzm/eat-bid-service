/**
 * @module 책임: 기준 사업장이 넣을 수 있는 다른 열린 공고를 마감이 가까운 순으로 세운다. 지역은 사업장의 참가제한지역이고 이 공고의 공고지역으로 미루어 정하지 않는다. 이용권이
 * 없으면 값 열을 두지 않는다.
 */
import type { MyBidBoardV1Response } from '@eatbid/contracts/api/v1/me';

import {
  presentBidValue,
  type BidValueCellView
} from '@/entities/bid-value-cell/utils/present-bid-value';
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';

import { clockText } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';

export interface NearNotice {
  readonly auctionId: string;
  /** `11.23` */
  readonly day: string;
  /** `10:00` */
  readonly clock: string;
  readonly school: string;
  readonly item: string;
  readonly baseAmount: string | null;
  readonly value: BidValueCellView | null;
}

export interface NearBoard {
  /** 사업장의 넣을 지역 이름이다. 아직 모르면 비어 있다. */
  readonly areas: readonly string[];
  readonly areaIds: readonly string[];
  /** 이용권이 있어 값 열을 두는가다. */
  readonly valued: boolean;
  readonly rows: readonly NearNotice[];
}

const NO_BOARD: NearBoard = { areas: [], areaIds: [], valued: false, rows: [] };

function dayText(instant: string): string {
  const [, month, day] = kstDateTextOf(instantMilliseconds(instant)).split('-');
  return `${Number(month)}.${Number(day)}`;
}

export function presentNear(
  response: MyBidBoardV1Response,
  businessId: string,
  except: string
): NearBoard {
  const { regionPreference: preference } = response;
  if (preference !== 'confirmed') return NO_BOARD;
  const own = response.businessAreas?.find(
    ({ registeredBusinessId }) => registeredBusinessId === businessId
  );
  if (own === undefined || own.source === 'unset') return NO_BOARD;
  const rows = response.rows
    // 마감 시각을 모르는 공고는 가까운 순에 세울 자리가 없다.
    .flatMap((row) =>
      row.auctionId === except || row.closesAt === null ? [] : [{ row, closesAt: row.closesAt }]
    )
    .toSorted(
      (left, right) => instantMilliseconds(left.closesAt) - instantMilliseconds(right.closesAt)
    )
    .map(({ row, closesAt }): NearNotice => {
      const cell = row.businessCells?.find((each) => each.registeredBusinessId === businessId);
      return {
        auctionId: row.auctionId,
        day: dayText(closesAt),
        clock: clockText(closesAt),
        school: row.organizationLabel ?? row.title ?? '학교 이름 모름',
        item: row.itemLabel?.split(',').join(', ') ?? '품목 모름',
        baseAmount: row.baseAmount?.amount ?? null,
        value: cell === undefined ? null : presentBidValue(cell.cell)
      };
    });
  return {
    areas: own.eligibilityAreas.map(
      ({ label, code }) => label?.replace('/', ' ') ?? `지역 코드 ${code}`
    ),
    areaIds: own.eligibilityAreas.map(({ codeValueId }) => codeValueId),
    valued: rows.length > 0 && !rows.some(({ value }) => value?.kind === 'no-pass'),
    rows
  };
}

/** 품목이 하나라도 겹치는 공고다. */
export function nearOfItems(
  rows: readonly NearNotice[],
  items: readonly string[]
): readonly NearNotice[] {
  return rows.filter(({ item }) => item.split(',').some((part) => items.includes(part.trim())));
}
