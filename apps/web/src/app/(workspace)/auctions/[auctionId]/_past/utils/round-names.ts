/**
 * @module 책임: 고른 공고의 명단을 누를 수 있는 줄로 만든다. 하한 이상을 값이 낮은 차례로 세우고 eatbid 값과 전국 값을 그 값의 자리에 끼운다. 하한미달은 뒤에 선다.
 */
import type { SelectableValueMethod } from '@eatbid/contracts/api/v1/me';

import { RECOMMENDED_SHORT } from '@/entities/value-method/utils/recommended-name';

import {
  modelNameOf,
  NATIONAL_NAME,
  type NoticeValues
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { placeOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import type { BookRow, RoundBook } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';

export interface NameRow {
  readonly key: string;
  readonly kind: 'won' | 'own' | 'firm' | 'eatbid' | 'national';
  readonly place: string;
  readonly name: string;
  /** 이 공고의 달에 `eatbid 추천`과 같은 방식이다. 그 방식의 줄은 따로 세우지 않는다. */
  readonly method?: SelectableValueMethod | null;
  readonly rate: Rate;
  /** 업체의 줄이면 업체 번호, eatbid 값의 줄이면 null이다. */
  readonly party: string | null;
  /** eatbid 값의 줄이 켜고 끄는 그림의 줄이다. */
  readonly line: string | null;
}

export function nameRows(input: {
  readonly round: Round;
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
  const { picked } = values;
  const recommended: readonly NameRow[] =
    picked === null
      ? []
      : [
          {
            key: 'eatbid',
            kind: 'eatbid',
            place: '',
            name: RECOMMENDED_SHORT,
            method: picked.same,
            rate: picked.rate,
            party: null,
            line: 'eatbid'
          }
        ];
  const models = values.models
    .filter(({ modelId }) => modelId !== picked?.same)
    .map(
      ({ modelId, rate }): NameRow => ({
        key: modelId,
        kind: 'eatbid',
        place: '',
        name: `eatbid ${modelNameOf(modelId)}`,
        rate,
        party: null,
        line: `model-${modelId}`
      })
    );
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
  const isLow = ({ rate }: NameRow) => Number(round.floor !== null && rate.at < round.floor.at);
  return [...firms, ...recommended, ...models, ...national].toSorted(
    (left, right) =>
      isLow(left) - isLow(right) ||
      left.rate.at - right.rate.at ||
      Number(left.kind === 'eatbid') - Number(right.kind === 'eatbid')
  );
}

export type NamesState = 'ready' | 'waiting' | 'failed';

/** 고른 공고의 명단이 책에 있으면 다른 공고를 아직 읽고 있어도 세운다. */
export function namesStateOf(
  round: Round | undefined,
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
