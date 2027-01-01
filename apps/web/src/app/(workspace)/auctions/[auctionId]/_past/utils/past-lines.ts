/**
 * @module 책임: 펼친 지난 낙찰 칸의 줄 — 실제 낙찰, 하한, 내 사업장, eatbid 추천, 전국 값, 더한 업체, 참여 업체 전체, 지역 낙찰 — 을 한 차례로 세우고, 줄마다 값과
 * 등수를 찾는 법과 켜짐을 정한다. 다른 내 사업장이 많으면 한 줄로 묶는다.
 */
import {
  NATIONAL_NAME,
  offeredIn,
  type EatbidValues
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { ADDED_LOOKS, LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { isLow, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { placeOf, pointOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { recommendedSeries, type PastSeries } from './past-series';
import type { NowColumn } from './now-column';
import { lineShown, type PastView } from './past-view';

/** 이보다 많으면 `다른 내 사업장` 한 줄로 묶는다. */
export const OWN_LINES = 3;

export interface PastLine extends PastSeries {
  /** `value`는 공고마다 값 하나인 줄이다. 나머지는 그리는 법이 다르다. */
  readonly kind: 'value' | 'floor' | 'group' | 'crowd' | 'region';
  readonly on: boolean;
  /** 0이면 하한미달이다. 등수를 말할 수 없으면 null이다. 1등이라고 낙찰은 아니다. */
  readonly placeOf: (round: Round) => number | null;
  /** 서버가 말한 낙찰이다. 업체는 낙찰 업체, 추천은 그 값이면 낙찰했을 공고다. */
  readonly wonIn: (round: Round) => boolean;
  /** `낙찰 1/12건`의 분모에 드는 공고다. 넣지 않은 공고에서 받은 추천은 보이기만 하고 세지 않는다. */
  readonly countedIn: (round: Round) => boolean;
  /** 뺄 수 있는 줄의 업체다. */
  readonly added?: { readonly party: string; readonly name: string };
  /** 띠로 그리는 줄의 아래, 가운데, 위다. */
  readonly bandOf?: (round: Round) => RegionBand | null;
  /** 줄의 값을 아직 읽고 있다. 값이 없다고 적지 않고 비워 둔다. */
  readonly waiting?: boolean;
  /** 묶은 줄의 업체들이다. */
  readonly parties?: readonly string[];
}

export interface RegionBand {
  readonly low: Rate;
  readonly middle: Rate;
  readonly high: Rate;
}

/** 고른 사업장이 아닌 내 사업장의 줄 이름이다. */
export const ownKey = (party: string) => `own-${party}` as const;
/** 다른 내 사업장을 한데 묶은 줄이다. */
export const OWN_GROUP = 'own';

/** 내 사업장이나 추천의 줄이다. 이번 공고에 값이 없으면 빈칸이 아니라 `–`로 적는다. */
export function isOwnLine(key: string): boolean {
  return key === 'mine' || key === 'eatbid' || key.startsWith(ownKey(''));
}

export interface PastSource {
  readonly rounds: readonly Round[];
  /** 지난 공고에 한 번도 넣지 않은 사업장도 이번 값이 있으면 줄이 선다. */
  readonly now: Pick<NowColumn, 'mine' | 'eatbid' | 'others'> | null;
  readonly businesses: readonly OwnBusiness[];
  readonly standing: OwnBusiness | null;
  readonly values: EatbidValues;
  readonly region: {
    readonly name: string;
    readonly waiting: boolean;
    readonly of: (round: Round) => RegionBand | null;
  } | null;
}

const NO_PLACE = () => null;
const NEVER = () => false;
/** 등수를 말하지 않는 값도 하한미달이면 흐린다. */
const lowOnly = (rate: Rate | null, { floor }: Round) =>
  rate !== null && isLow(rate, floor) ? 0 : null;

function firmLine(
  party: string,
  name: string,
  rest: Pick<PastLine, 'key' | 'look' | 'on'> & Pick<Partial<PastLine>, 'added'>
): PastLine {
  return {
    kind: 'value',
    name,
    joined: true,
    countedIn: (round) => pointOf(round, party) !== null,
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
  const { rounds, now, businesses, standing, values, region } = source;
  const isOn = (key: string, first: boolean) => lineShown(view.shown, key, first);
  const party = standing?.supplierPartyId ?? null;
  const bid = (id: string | null) =>
    id !== null && rounds.some((round) => pointOf(round, id) !== null);
  const others = businesses.flatMap((business) =>
    business.businessId !== standing?.businessId && bid(business.supplierPartyId)
      ? [{ ...business, party: business.supplierPartyId ?? '' }]
      : []
  );
  const grouped = others.length > OWN_LINES;
  // 이번 공고에 넣은 값은 접힌 그림에서 이미 보였다. 그 사업장의 줄을 끈 채로 펼치면 값이 사라진다.
  const bidNow = new Set(now?.others.flatMap(({ kind, party }) => (kind === 'own' ? party : [])));
  const national = (round: Round) =>
    pointOf(round, party) === null ? values.of(round.auctionId).national : null;
  const recommended = recommendedSeries(values);
  const picked = ({ auctionId }: Round) => values.of(auctionId).picked;
  const offered = ({ auctionId }: Round) => offeredIn(values.of(auctionId));

  return [
    {
      key: 'won',
      kind: 'value',
      name: '실제 낙찰',
      look: LOOKS.won,
      on: isOn('won', true),
      joined: true,
      countedIn: NEVER,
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
      countedIn: NEVER,
      rateOf: (round) => round.floor,
      tagOf: () => '하한',
      placeOf: NO_PLACE,
      wonIn: NEVER
    },
    ...(standing !== null && party !== null && (bid(party) || now?.mine != null)
      ? [firmLine(party, standing.name, { key: 'mine', look: LOOKS.mine, on: isOn('mine', true) })]
      : []),
    ...(grouped
      ? []
      : others.map((business) =>
          firmLine(business.party, business.name, {
            key: ownKey(business.party),
            look: LOOKS.own,
            on: isOn(ownKey(business.party), bidNow.has(business.party))
          })
        )),
    ...(grouped
      ? [
          {
            key: OWN_GROUP,
            kind: 'group' as const,
            name: '다른 내 사업장',
            look: LOOKS.own,
            on: isOn(OWN_GROUP, true),
            joined: false,
            countedIn: NEVER,
            rateOf: NO_PLACE,
            tagOf: () => '',
            placeOf: NO_PLACE,
            wonIn: NEVER,
            parties: others.map((business) => business.party)
          }
        ]
      : []),
    ...(rounds.some((round) => offered(round) !== null) || now?.eatbid != null
      ? [
          {
            ...recommended,
            kind: 'value' as const,
            on: isOn(recommended.key, true),
            countedIn: (round: Round) => picked(round) !== null,
            placeOf: (round: Round) => {
              const value = picked(round);
              return value === null
                ? lowOnly(offered(round)?.rate ?? null, round)
                : placeOf(value.rate, round, party);
            },
            wonIn: (round: Round) => picked(round)?.won === true
          }
        ]
      : []),
    ...(rounds.some((round) => national(round) !== null)
      ? [
          {
            key: 'national',
            kind: 'value' as const,
            name: NATIONAL_NAME,
            look: LOOKS.national,
            on: isOn('national', true),
            joined: false,
            countedIn: NEVER,
            rateOf: national,
            tagOf: () => NATIONAL_NAME,
            // 전국 값은 사업장의 값이 아니라 등수와 낙찰 건수를 말하지 않는다.
            placeOf: (round: Round) => lowOnly(national(round), round),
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
      countedIn: NEVER,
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
            countedIn: NEVER,
            rateOf: (round: Round) => region.of(round)?.middle ?? null,
            bandOf: region.of,
            waiting: region.waiting,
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
  return lines.find(({ key }) => key === ownKey(party))?.key ?? null;
}
