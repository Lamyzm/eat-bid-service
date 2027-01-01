/**
 * @module 책임: 지역 상세의 계정 몫 칸 표시 모델을 만든다 — 내 사업장 성적 줄과 그 사업장들이 넣은 자리(그림의 파랑·빨강 점), 이 지역의
 * 지금 열린 공고 줄. 공개 칸과 따로 실패할 수 있어 칸마다 `unread`를 둔다.
 */
import type { MyAreaRecordV1Response, MyBidBoardV1Response } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import {
  presentBidValue,
  type BidValueCellView
} from '@/entities/bid-value-cell/utils/present-bid-value';
import type { OpenNoticeView } from '@/entities/open-notice/components/open-notice-item';
import { buildAuctionRoute } from '@/routing/auction';
import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';

import type { MyBidSource } from '../_distribution/utils/award-dots';
import { dayText, KST, pad } from './area-dates';

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;
/** 판에 먼저 보이는 열린 공고 수다(시안). 나머지는 넣을 공고 화면에서 이 지역만 걸러 본다. */
const OPEN_SHOWN = 8;

export interface AreaBusiness {
  readonly businessId: string;
  readonly name: string;
}

export interface RecordRowView {
  readonly businessId: string;
  readonly name: string;
  readonly entered: number;
  readonly won: number;
  readonly above: number;
  readonly under: number;
}

export type RecordView =
  | {
      readonly kind: 'rows';
      readonly rows: readonly RecordRowView[];
      /** 그림에 겹칠 넣은 자리다. 고른 사업장으로 거르는 일은 화면(client)이 한다. */
      readonly bids: readonly MyBidSource[];
    }
  | { readonly kind: 'empty' }
  | { readonly kind: 'unread' };

export interface OpenRowView {
  readonly notice: OpenNoticeView;
  /** 줄의 값 자리다. 값을 받는 사업장이 없으면 null이고 줄은 `–`를 둔다. */
  readonly value: BidValueCellView | null;
}

export type OpenView =
  | { readonly kind: 'rows'; readonly rows: readonly OpenRowView[]; readonly total: number }
  | { readonly kind: 'unread' };

export function presentRecord(
  record: MyAreaRecordV1Response | null,
  businesses: readonly AreaBusiness[]
): RecordView {
  if (record === null) return { kind: 'unread' };
  const names = new Map(businesses.map((business) => [business.businessId, business.name]));
  const rows = record.rows
    .map((row) => {
      const gaps = row.bids.flatMap((bid) =>
        bid.aboveFloorPp === null ? [] : [bid.aboveFloorPp.value]
      );
      return {
        businessId: row.businessId,
        name: names.get(row.businessId) ?? '사업장',
        entered: row.enteredCount,
        won: row.wonCount,
        above: gaps.filter((gap) => !gap.startsWith('-')).length,
        under: gaps.filter((gap) => gap.startsWith('-')).length
      };
    })
    .toSorted((a, b) => b.entered - a.entered);
  if (rows.length === 0) return { kind: 'empty' };
  const bids = record.rows.flatMap((row) =>
    row.bids.flatMap((bid) =>
      bid.aboveFloorPp === null
        ? []
        : [
            {
              key: `${row.businessId}-${bid.auctionId}`,
              businessId: row.businessId,
              businessName: names.get(row.businessId) ?? '사업장',
              at: instantMilliseconds(bid.openedAt),
              gapPp: bid.aboveFloorPp.value,
              dateText: dayText(bid.openedAt),
              gapText: formatPercentPointDelta(bid.aboveFloorPp.value),
              won: bid.won
            }
          ]
    )
  );
  return { kind: 'rows', rows, bids };
}

function closesText(instant: string): string {
  const at = Temporal.Instant.from(instant).toZonedDateTimeISO(KST);
  return `${at.month}.${pad(at.day)} (${WEEKDAYS[at.dayOfWeek - 1] ?? ''}) ${pad(at.hour)}:${pad(at.minute)}`;
}

/** 열린 공고 줄의 둘째 줄 글: 값 받는 첫 사업장 이름 + `외 N곳`, 값 안 받는 곳 수(core9 결정 3). */
function businessesText(
  cells: readonly { readonly name: string; readonly receives: boolean }[]
): string {
  const receiving = cells.filter((cell) => cell.receives);
  const rest = cells.length - receiving.length;
  const head = receiving[0];
  const parts = [
    head === undefined
      ? null
      : `${head.name}${receiving.length > 1 ? ` 외 ${receiving.length - 1}곳` : ''}`,
    rest === 0 ? null : `값 안 받는 곳 ${formatCount(rest, '곳')}`
  ].filter((part) => part !== null);
  return parts.length === 0 ? '넣을 사업장 없음' : parts.join(' · ');
}

export function presentOpen(
  board: MyBidBoardV1Response | null,
  businesses: readonly AreaBusiness[]
): OpenView {
  if (board === null) return { kind: 'unread' };
  const names = new Map(businesses.map((business) => [business.businessId, business.name]));
  const rows = board.rows.toSorted((a, b) => (a.closesAt ?? '').localeCompare(b.closesAt ?? ''));
  const shown = rows.slice(0, OPEN_SHOWN).map((row, index, list) => {
    // 계정 사업장 목록에 없는 칸은 이름을 말할 수 없어 뺀다.
    const mine = (row.businessCells ?? []).filter((cell) => names.has(cell.registeredBusinessId));
    const cells = mine
      .filter((cell) => cell.cell.state !== 'out-of-area')
      .map((cell) => ({
        name: names.get(cell.registeredBusinessId) ?? '',
        receives: cell.cell.state !== 'not-receiving',
        view: presentBidValue(cell.cell)
      }));
    const previous = list[index - 1];
    const sameAsAbove =
      previous !== undefined &&
      previous.organizationLabel === row.organizationLabel &&
      previous.closesAt === row.closesAt;
    return {
      notice: {
        auctionId: row.auctionId,
        href: buildAuctionRoute({ auctionId: row.auctionId }),
        school: row.organizationLabel ?? '기관 이름 없음',
        // eaT 품목 글은 `육류 , 가금류`처럼 쉼표 앞에 빈칸이 있다. 다른 품목 표기와 같이 가운뎃점으로 잇는다.
        item: row.itemLabel === null ? null : row.itemLabel.split(/\s*,\s*/).join('·'),
        sameAsAbove,
        closes: sameAsAbove || row.closesAt === null ? null : closesText(row.closesAt),
        // 계약한 지역에 열리지 않은 공고라 값이 없을 뿐, 사업장이 넣을 수 있는지는 모른다(ADR 0156 결정 1).
        businesses: mine.length > 0 && cells.length === 0 ? '값 없음' : businessesText(cells)
      },
      value: cells.find((cell) => cell.receives)?.view ?? null
    };
  });
  return { kind: 'rows', rows: shown, total: rows.length };
}
