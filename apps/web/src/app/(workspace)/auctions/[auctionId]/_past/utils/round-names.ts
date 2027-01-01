/**
 * @module 책임: 고른 공고의 명단을 누를 수 있는 줄로 만든다. 하한 이상을 값이 낮은 차례로 세우고 eatbid 값과 전국 값을 그 값의 자리에 끼운다. 하한미달은 뒤에 선다.
 */
import { RECOMMENDED_SHORT } from '@/entities/value-method/utils/recommended-name';

import {
  NATIONAL_NAME,
  offeredIn,
  type NoticeValues
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { isLow, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { placeOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import type { BookRow, RoundBook } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';

export interface NameRow {
  readonly key: string;
  readonly kind: 'won' | 'own' | 'firm' | 'eatbid' | 'national';
  readonly place: string;
  readonly name: string;
  readonly rate: Rate;
  /** 업체의 줄이면 업체 번호, eatbid 값의 줄이면 null이다. */
  readonly party: string | null;
  /** eatbid 값의 줄이 켜고 끄는 그림의 줄이다. */
  readonly line: string | null;
}

export function nameRows(input: {
  readonly round: Pick<Round, 'floor' | 'points'> & {
    readonly win: Pick<NonNullable<Round['win']>, 'party' | 'rate'> | null;
  };
  readonly rows: readonly BookRow[];
  readonly own: ReadonlySet<string>;
  readonly standingBid: boolean;
  readonly values: NoticeValues;
}): readonly NameRow[] {
  const { round, rows, own, standingBid, values } = input;
  const firms = rows.map(({ party, name, rate }, index): NameRow => {
    const won = round.win?.party === party && rate.at === round.win.rate.at;
    const place = placeOf(rate, round, party);
    return {
      key: `${party}-${index}`,
      kind: won ? 'won' : own.has(party) ? 'own' : 'firm',
      place: won ? '낙찰' : place === 0 ? '미달' : place === null ? '' : String(place),
      name,
      rate,
      party,
      line: null
    };
  });
  const offered = offeredIn(values);
  const recommended: readonly NameRow[] =
    offered === null
      ? []
      : [
          {
            key: 'eatbid',
            kind: 'eatbid',
            place: '',
            name: RECOMMENDED_SHORT,
            rate: offered.rate,
            party: null,
            line: 'eatbid'
          }
        ];
  const national: readonly NameRow[] =
    standingBid || values.national === null
      ? []
      : [
          {
            key: 'national',
            kind: 'national',
            place: '',
            name: NATIONAL_NAME,
            rate: values.national,
            party: null,
            line: 'national'
          }
        ];
  const sunk = ({ rate }: NameRow) => Number(isLow(rate, round.floor));
  return [...firms, ...recommended, ...national].toSorted(
    (left, right) =>
      sunk(left) - sunk(right) ||
      left.rate.at - right.rate.at ||
      Number(left.kind === 'eatbid') - Number(right.kind === 'eatbid')
  );
}

export type NamesState = 'ready' | 'waiting' | 'failed';

/** 고른 공고의 명단이 책에 있으면 다른 공고를 아직 읽고 있어도 세운다. */
export function namesStateOf(
  round: Pick<Round, 'auctionId'> | undefined,
  {
    book,
    waiting,
    failed
  }: { readonly book: RoundBook; readonly waiting: boolean; readonly failed: boolean }
): NamesState {
  if (round === undefined || book.has(round.auctionId)) return 'ready';
  if (waiting) return 'waiting';
  return failed ? 'failed' : 'ready';
}
