/**
 * @module 책임: 펼친 칸의 두 표를 만든다 — 실제로 넣은 값과 방식마다의 요약, 공고마다 값과 등수. 낙찰했을지는 서버가 센 것을 쓰고, 등수는 명단에서 그 사업장의 값만 바꿔
 * 센다.
 */
import type { SelectableValueMethod } from '@eatbid/contracts/api/v1/me';
import { valueModelWords } from '@eatbid/state-words';

import {
  RECOMMENDED_NAME,
  RECOMMENDED_SHORT
} from '@/entities/value-method/utils/recommended-name';

import { dotDateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import { medianOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import {
  modelNameOf,
  soleSourceOf,
  type EatbidValues
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { gapOf, rateOf, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { placeOf, pointOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

export interface ReplayCell {
  readonly rate: Rate;
  readonly won: boolean;
  readonly low: boolean;
  /** `2등`, `낙찰`, `하한미달`이다. 명단을 못 읽었으면 null이다. */
  readonly place: string | null;
  /** 추천이 달마다 다른 방식일 때 그 달의 방식이다. */
  readonly method: SelectableValueMethod | null;
}

export interface ReplayRow {
  readonly auctionId: string;
  readonly date: string;
  readonly bidderCount: number;
  readonly floor: Rate | null;
  readonly win: { readonly rate: Rate; readonly name: string } | null;
  /** 줄 이름의 차례와 같다. 그 방식의 값이 없으면 null이다. */
  readonly cells: readonly (ReplayCell | null)[];
}

export interface ReplayLine {
  readonly key: string;
  readonly name: string;
  /** 공고마다의 표에서 열 머리다. 방식이 넷이면 이름을 줄여야 한 창에 선다. */
  readonly head: string;
  /** `eatbid 추천`과 합친 방식이다. */
  readonly method: SelectableValueMethod | null;
  /** 이 줄의 값이 무엇인지다. 추천이 어느 방식인지 아는 공고가 하나도 없으면 null이다. */
  readonly note: string | null;
  readonly mine: boolean;
  readonly won: number;
  readonly above: number;
  readonly below: number;
  /** 하한 이상인 공고에서 낙찰값과 차이의 가운데 값이다. */
  readonly gap: Rate | null;
}

export interface ReplaySheet {
  readonly lines: readonly ReplayLine[];
  /** 최근 공고부터다. */
  readonly rows: readonly ReplayRow[];
}

/** 기준 사업장이 넣었고 eatbid 값도 있는 공고다. 접힌 칸이 센 공고와 같다. */
export function replayedRounds(rounds: readonly Round[], values: EatbidValues): readonly Round[] {
  return rounds.filter(({ auctionId }) => values.of(auctionId).picked !== null);
}

/** 나눈 값은 어느 방식의 값과도 달라 `방식의 값`이라고 적을 수 없다. */
function recommendedNoteOf(
  sole: SelectableValueMethod | null,
  rows: readonly ReplayRow[]
): string | null {
  if (sole !== null) return valueModelWords(sole).description;
  const known = rows.some(({ cells: [, recommended] }) => recommended?.method != null);
  return known ? '달마다 선정한 방식의 값' : null;
}

function cellOf(
  round: Round,
  rate: Rate,
  won: boolean,
  party: string | null,
  method: SelectableValueMethod | null = null
): ReplayCell {
  const place = placeOf(rate, round, party);
  const low = round.floor !== null && rate.at < round.floor.at;
  return {
    rate,
    won,
    low,
    place: won ? '낙찰' : low ? '하한미달' : place === null ? null : `${place}등`,
    method
  };
}

export function presentReplay(
  rounds: readonly Round[],
  values: EatbidValues,
  standing: OwnBusiness
): ReplaySheet {
  const party = standing.supplierPartyId;
  const sole = soleSourceOf(values, rounds);
  const modelIds = values.modelIds.filter((modelId) => modelId !== sole);
  const rows = rounds.toReversed().map((round): ReplayRow => {
    const own = pointOf(round, party);
    const { picked, models } = values.of(round.auctionId);
    return {
      auctionId: round.auctionId,
      date: dotDateOf(round.openedAt),
      bidderCount: round.bidderCount,
      floor: round.floor,
      win: round.win,
      cells: [
        own === null
          ? null
          : cellOf(round, own, party !== null && round.win?.party === party, party),
        picked === null
          ? null
          : cellOf(
              round,
              picked.rate,
              picked.won === true,
              party,
              sole === null ? picked.same : null
            ),
        ...modelIds.map((modelId) => {
          const found = models.find((model) => model.modelId === modelId);
          return found === undefined ? null : cellOf(round, found.rate, found.won === true, party);
        })
      ]
    };
  });
  const names = [
    {
      key: 'mine',
      name: standing.name,
      head: standing.name,
      method: null,
      note: '실제로 넣은 값',
      mine: true
    },
    {
      key: 'eatbid',
      name: RECOMMENDED_NAME,
      head: RECOMMENDED_SHORT,
      method: sole,
      note: recommendedNoteOf(sole, rows),
      mine: false
    },
    ...modelIds.map((modelId) => ({
      key: modelId,
      name: `eatbid ${modelNameOf(modelId)}`,
      head: modelNameOf(modelId),
      method: null,
      note: valueModelWords(modelId).description,
      mine: false
    }))
  ];
  return { rows, lines: names.map((line, index) => ({ ...line, ...summaryOf(rows, index) })) };
}

function summaryOf(rows: readonly ReplayRow[], index: number) {
  const found = rows.flatMap(({ cells, win }) => {
    const cell = cells[index] ?? null;
    return cell === null ? [] : [{ cell, win }];
  });
  const above = found.filter(({ cell }) => !cell.low);
  const gap = medianOf(
    above.flatMap(({ cell, win }) => (win === null ? [] : [gapOf(cell.rate, win.rate).text]))
  );
  return {
    won: found.filter(({ cell }) => cell.won).length,
    above: above.length,
    below: found.length - above.length,
    gap: gap === null ? null : rateOf(gap)
  };
}
