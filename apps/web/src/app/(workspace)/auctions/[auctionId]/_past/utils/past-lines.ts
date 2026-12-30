/**
 * @module 책임: 펼친 지난 낙찰 칸의 줄 — 실제 낙찰, 하한, 내 사업장, eatbid 추천과 방식들, 전국 값, 더한 업체, 참여 업체 전체, 지역 낙찰 — 을 한 차례로 세우고, 줄마다 값과
 * 등수를 찾는 법과 켜짐을 정한다. 다른 내 사업장이 많으면 한 줄로 묶는다. 추천과 같은 방식은 추천 줄이 함께 말한다.
 */
import {
  modelNameOf,
  NATIONAL_NAME,
  type EatbidValues
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import {
  ADDED_LOOKS,
  LOOKS,
  modelLook
} from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { placeOf, pointOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { recommendedSeries, type PastSeries } from './past-series';
import type { PastView } from './past-view';

/** 이보다 많으면 `다른 내 사업장` 한 줄로 묶는다. */
const OWN_LINES = 3;

export interface PastLine extends PastSeries {
  /** `value`는 공고마다 값 하나인 줄이다. 나머지는 그리는 법이 다르다. */
  readonly kind: 'value' | 'floor' | 'group' | 'crowd' | 'region';
  readonly on: boolean;
  /** 0이면 하한미달이다. 등수를 말할 수 없으면 null이다. 1등이라고 낙찰은 아니다. */
  readonly placeOf: (round: Round) => number | null;
  /** 서버가 말한 낙찰이다. 업체는 낙찰 업체, 방식은 그 값이면 낙찰했을 공고다. */
  readonly wonIn: (round: Round) => boolean;
  /** `낙찰 1/12건`을 세는 줄이다. */
  readonly counted: boolean;
  /** 뺄 수 있는 줄의 업체다. */
  readonly added?: { readonly party: string; readonly name: string };
  /** 띠로 그리는 줄의 아래, 가운데, 위다. */
  readonly bandOf?: (round: Round) => RegionBand | null;
  /** 묶은 줄의 업체들이다. */
  readonly parties?: readonly string[];
}

export interface RegionBand {
  readonly low: Rate;
  readonly middle: Rate;
  readonly high: Rate;
}

export interface PastSource {
  readonly rounds: readonly Round[];
  readonly businesses: readonly OwnBusiness[];
  readonly standing: OwnBusiness | null;
  readonly values: EatbidValues;
  readonly region: {
    readonly name: string;
    readonly of: (round: Round) => RegionBand | null;
  } | null;
}

const NO_PLACE = () => null;
const NEVER = () => false;

function firmLine(
  party: string,
  name: string,
  rest: Pick<PastLine, 'key' | 'look' | 'on'> & Pick<Partial<PastLine>, 'added'>
): PastLine {
  return {
    kind: 'value',
    name,
    joined: true,
    counted: true,
    rateOf: (round) => pointOf(round, party),
    tagOf: () => name,
    placeOf: (round) => {
      const rate = pointOf(round, party);
      return rate === null ? null : placeOf(rate, round, party);
    },
    wonIn: (round) => round.win?.party === party,
    ...rest
  };
}

/** 줄을 정하는 고른 것이다. 세로축이나 선으로 잇기는 줄을 바꾸지 않는다. */
type LinePicks = Pick<PastView, 'shown' | 'mode' | 'added'>;

export function pastLines(source: PastSource, view: LinePicks): readonly PastLine[] {
  const { rounds, businesses, standing, values, region } = source;
  const isOn = (key: string, first: boolean) => view.shown[key] ?? first;
  const party = standing?.supplierPartyId ?? null;
  const bid = (id: string | null) =>
    id !== null && rounds.some((round) => pointOf(round, id) !== null);
  const others = businesses.flatMap((business) =>
    business.businessId !== standing?.businessId && bid(business.supplierPartyId)
      ? [{ ...business, party: business.supplierPartyId ?? '' }]
      : []
  );
  const grouped = others.length > OWN_LINES;
  const national = (round: Round) =>
    pointOf(round, party) === null ? values.of(round.auctionId).national : null;
  const valued = rounds.some(({ auctionId }) => values.of(auctionId).models.length > 0);
  const recommended = recommendedSeries(rounds, values);
  const picked = ({ auctionId }: Round) => values.of(auctionId).picked;

  return [
    {
      key: 'won',
      kind: 'value',
      name: '실제 낙찰',
      look: LOOKS.won,
      on: isOn('won', true),
      joined: true,
      counted: false,
      rateOf: (round) => round.win?.rate ?? null,
      tagOf: (round) => round.win?.name ?? '실제 낙찰',
      placeOf: NO_PLACE,
      wonIn: NEVER
    },
    {
      key: 'floor',
      kind: 'floor',
      name: '하한',
      look: LOOKS.floor,
      on: isOn('floor', true),
      joined: false,
      counted: false,
      rateOf: (round) => round.floor,
      tagOf: () => '하한',
      placeOf: NO_PLACE,
      wonIn: NEVER
    },
    ...(standing !== null && party !== null && bid(party)
      ? [firmLine(party, standing.name, { key: 'mine', look: LOOKS.mine, on: isOn('mine', true) })]
      : []),
    ...(grouped
      ? []
      : others.map((business) =>
          firmLine(business.party, business.name, {
            key: `own-${business.party}`,
            look: LOOKS.own,
            on: isOn(`own-${business.party}`, false)
          })
        )),
    ...(grouped
      ? [
          {
            key: 'own',
            kind: 'group' as const,
            name: '다른 내 사업장',
            look: LOOKS.own,
            on: isOn('own', true),
            joined: false,
            counted: false,
            rateOf: NO_PLACE,
            tagOf: () => '',
            placeOf: NO_PLACE,
            wonIn: NEVER,
            parties: others.map((business) => business.party)
          }
        ]
      : []),
    ...(rounds.some((round) => picked(round) !== null)
      ? [
          {
            ...recommended,
            kind: 'value' as const,
            on: isOn(recommended.key, true),
            counted: true,
            placeOf: (round: Round) => {
              const value = picked(round);
              return value === null ? null : placeOf(value.rate, round, party);
            },
            wonIn: (round: Round) => picked(round)?.won === true
          }
        ]
      : []),
    ...(valued ? values.modelIds : []).flatMap((modelId): PastLine[] => {
      if (modelId === recommended.method) return [];
      const found = (round: Round) =>
        values.of(round.auctionId).models.find((model) => model.modelId === modelId) ?? null;
      const name = `eatbid ${modelNameOf(modelId)}`;
      return [
        {
          key: `model-${modelId}`,
          kind: 'value',
          name,
          look: modelLook(modelId),
          on: isOn(`model-${modelId}`, false),
          joined: true,
          counted: true,
          rateOf: (round) => found(round)?.rate ?? null,
          tagOf: () => name,
          placeOf: (round) => {
            const value = found(round);
            return value === null ? null : placeOf(value.rate, round, party);
          },
          wonIn: (round) => found(round)?.won === true
        }
      ];
    }),
    ...(rounds.some((round) => national(round) !== null)
      ? [
          {
            key: 'national',
            kind: 'value' as const,
            name: NATIONAL_NAME,
            look: LOOKS.national,
            on: isOn('national', true),
            joined: false,
            counted: false,
            rateOf: national,
            tagOf: () => NATIONAL_NAME,
            // 전국 값은 사업장의 값이 아니라 등수와 낙찰 건수를 말하지 않는다. 하한미달만 흐린다.
            placeOf: (round: Round) => {
              const rate = national(round);
              return rate !== null && round.floor !== null && rate.at < round.floor.at ? 0 : null;
            },
            wonIn: NEVER
          }
        ]
      : []),
    ...view.added.map(({ party: added, name, tone }) =>
      firmLine(added, name, {
        key: `added-${added}`,
        look: ADDED_LOOKS[tone] ?? LOOKS.crowd,
        on: true,
        added: { party: added, name }
      })
    ),
    {
      key: 'crowd',
      kind: 'crowd',
      name: '참여 업체 전체',
      look: LOOKS.crowd,
      on: isOn('crowd', true),
      joined: false,
      counted: false,
      rateOf: NO_PLACE,
      tagOf: () => '',
      placeOf: NO_PLACE,
      wonIn: NEVER
    },
    ...(region === null || view.mode === 'compare'
      ? []
      : [
          {
            key: 'region',
            kind: 'region' as const,
            name: region.name,
            look: LOOKS.region,
            on: isOn('region', false),
            joined: false,
            counted: false,
            rateOf: (round: Round) => region.of(round)?.middle ?? null,
            bandOf: region.of,
            tagOf: () => region.name,
            placeOf: NO_PLACE,
            wonIn: NEVER
          }
        ])
  ];
}

/** 명단에서 누른 업체가 켜고 끄는 줄이다. 이미 줄이 있는 업체가 아니면 null이고 새로 더한다. */
export function lineKeyOf(lines: readonly PastLine[], party: string, own: string | null) {
  if (party === own) return lines.some(({ key }) => key === 'mine') ? 'mine' : null;
  return lines.find(({ key }) => key === `own-${party}`)?.key ?? null;
}
