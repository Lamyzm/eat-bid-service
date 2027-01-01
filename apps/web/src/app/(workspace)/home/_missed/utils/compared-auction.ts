/**
 * @module 책임: 결과 공고 한 줄에서 내가 넣은 값과 eatbid 값을 사업장 하나의 짝으로 골라, 펼친 칸의 표와 값 자리가 함께 쓰는 꼴로 옮긴다.
 *
 * eatbid 값은 사업장마다 다르다. 한 공고에 여럿이 넣었을 때 어느 사업장의 짝을 보일지를 화면마다 정하면 같은 공고가 줄과 자에서 다른 값으로 보인다.
 */
import type { ResultAuctionRowWire } from '@eatbid/contracts/api/v1/me';

import { compareDecimals } from '@/shared/lib/decimal-sum';
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';

import { noticeSubject, type NoticeSubject } from '@/app/(workspace)/home/_utils/notice-subject';
import { organizationNameOf } from '@/app/(workspace)/home/_utils/notices';

export interface BusinessBid {
  readonly businessId: string;
  /** 기초금액 대비 %다. */
  readonly rate: string;
  readonly isBelowFloor: boolean;
}

export interface ComparedAuction {
  readonly auctionId: string;
  readonly organization: string;
  readonly subject: NoticeSubject;
  /** 개찰한 날(`2026-12-24`)이다. */
  readonly openedOn: string;
  readonly bidderCount: number | null;
  readonly baseAmount: string;
  /** 줄에 세운 짝의 사업장이다. */
  readonly businessId: string;
  /** 그 사업장이 넣은 값이다. 명단에서 읽지 못했으면 null이다. */
  readonly mine: string | null;
  /** 서버가 판정한 하한미달이다. 하한에 몇 원 모자란 값은 %가 하한과 같아, 화면이 %로 견주면 하한 이상이 된다. */
  readonly isMineBelowFloor: boolean;
  readonly eatbid: {
    readonly rate: string;
    readonly amount: string;
    readonly isBelowFloor: boolean;
  } | null;
  readonly floor: string | null;
  readonly winning: string | null;
  /** 넣은 값이 낙찰값이다. */
  readonly isMineWinning: boolean;
  /** 이름을 모르거나 업체를 가리지 못하면 null이다. */
  readonly winnerName: string | null;
  /** 이 공고에 함께 넣은 내 다른 사업장의 값이다. 낙찰값에 가까운 값부터다. */
  readonly others: readonly BusinessBid[];
}

type Entry = ResultAuctionRowWire['mine'][number];

const isWon = ({ result }: Entry) => result === 'won';
const isBelowFloor = ({ result }: Entry) => result === 'below-floor';
const isReplayWon = ({ methods }: Entry) => methods.selected?.won === true;

/** 낙찰이 되는 eatbid 값 가운데 가장 낮은 값의 사업장이다. 서버가 공고의 대표 값과 낙찰 금액을 고르는 차례와 같다. */
function lowestReplay(entries: readonly Entry[]): Entry | undefined {
  return entries
    .flatMap((entry) =>
      entry.methods.selected === null
        ? []
        : [{ entry, rate: entry.methods.selected.value.rate.value }]
    )
    .toSorted((left, right) => compareDecimals(left.rate, right.rate))[0]?.entry;
}

/** 둘 다 낙찰인 사업장, 내 값이 낙찰인 사업장, eatbid 값이 낙찰인 사업장, 낙찰값에 가장 가까운 사업장의 차례다. */
function shownEntry(row: ResultAuctionRowWire): Entry {
  const won = row.mine.filter(isWon);
  const [nearest] = row.mine;
  const shown =
    won.find(isReplayWon) ?? won[0] ?? lowestReplay(row.mine.filter(isReplayWon)) ?? nearest;
  if (shown === undefined) throw new Error('사업장 기록이 없는 결과 공고 줄이다.');
  return shown;
}

export function comparedAuction(row: ResultAuctionRowWire): ComparedAuction {
  const shown = shownEntry(row);
  // 낙찰한 사업장에 eatbid 값이 없거나 그 값이 낙찰이 아니어도, 공고의 대표 값이 이 공고를 묶음에 넣은 값이다.
  const eatbid =
    (isReplayWon(shown) ? shown.methods.selected : null) ??
    row.methods.selected ??
    shown.methods.selected;
  return {
    auctionId: row.auctionId,
    organization: organizationNameOf(row.organization.label),
    subject: noticeSubject({
      organization: row.organization.label,
      itemLabel: row.itemLabel,
      title: row.title
    }),
    openedOn: kstDateTextOf(instantMilliseconds(row.openedAt)),
    bidderCount: row.bidderCount,
    baseAmount: row.baseAmount.amount,
    businessId: shown.businessId,
    mine: shown.value?.rate.value ?? null,
    isMineBelowFloor: isBelowFloor(shown),
    eatbid:
      eatbid === null
        ? null
        : {
            rate: eatbid.value.rate.value,
            amount: eatbid.value.amount.amount,
            isBelowFloor: eatbid.belowFloor === true
          },
    floor: row.floor?.rate.value ?? null,
    winning: row.winning?.rate.value ?? null,
    isMineWinning: isWon(shown),
    winnerName: row.winner?.name ?? null,
    others: row.mine.flatMap((entry) =>
      entry.value === null || entry.businessId === shown.businessId
        ? []
        : [
            {
              businessId: entry.businessId,
              rate: entry.value.rate.value,
              isBelowFloor: isBelowFloor(entry)
            }
          ]
    )
  };
}

/** `2026-12-04`를 `12.4`로 쓴다. 이름 아래에 서는 짧은 날짜다. */
export function shortDay(day: string): string {
  return `${Number(day.slice(5, 7))}.${Number(day.slice(8))}`;
}

/** 응답 금액의 원 아래 글을 뗀다: `5449680.00` → `5449680`. */
export function wholeWon(amount: string): string {
  return amount.split('.')[0] ?? amount;
}
