/**
 * @module 책임: 공고 하나의 값들(하한·낙찰·내가 넣은 값·eatbid 값)을 낙찰값 기준의 짧은 가로 줄 위 자리와 점마다의 도움말로 옮긴다. 줄마다 낙찰값이 같은 자리에
 * 서야 여러 공고를 위아래로 견줄 수 있다. 여기의 자리는 그림에만 쓰고 글의 숫자는 응답 값을 그대로 쓴다.
 */
import { formatBidValuePercent, formatValuePercent } from '@/shared/lib/number-format';

import { firmNameOf } from './firm-name';
import { eatbidOf, type OpenedNotice } from './notices';

/** 낙찰값에서 이만큼 아래부터 위까지를 보인다(%p). 대부분의 투찰이 이 안에 들고, 넘는 값은 끝에 멈춘다. */
const BELOW = 1.2;
const ABOVE = 2.4;

export type TrackTone = 'floor' | 'winning' | 'eatbid' | 'mine';

export interface TrackMark {
  readonly key: string;
  readonly tone: TrackTone;
  /** 0~100이다. */
  readonly place: number;
  /** 점을 짚었을 때의 글이다: `가나푸드 90.531%`. */
  readonly tip: string;
}

function placeOf(rate: string, winning: number): number {
  const place = ((Number(rate) - (winning - BELOW)) / (BELOW + ABOVE)) * 100;
  return Math.round(Math.min(99, Math.max(1, place)) * 100) / 100;
}

/**
 * 그리는 차례대로다 — 뒤의 점이 앞의 점 위에 선다. 낙찰값을 모르는 공고(유찰·결과 모름)는 견줄 기준이 없어 null이고 줄을 그리지 않는다.
 *
 * @param nameOf 사업장 이름이다. 사업장이 하나뿐인 계정은 `내 값`을 준다.
 */
export function valueTrack(
  { winningRate, winner, floorRate, bids }: OpenedNotice,
  nameOf: (businessId: string) => string
): readonly TrackMark[] | null {
  if (winningRate === null) return null;
  const mark = (key: string, tone: TrackTone, rate: string, name: string): TrackMark => ({
    key,
    tone,
    place: placeOf(rate, Number(winningRate)),
    tip: `${name} ${tone === 'eatbid' ? formatBidValuePercent(rate) : formatValuePercent(rate)}`
  });
  const eatbid = eatbidOf(bids);
  return [
    ...(floorRate === null ? [] : [mark('floor', 'floor', floorRate, '하한')]),
    mark(
      'winning',
      'winning',
      winningRate,
      winner === null ? '실제 낙찰' : `${firmNameOf(winner.name)} 낙찰`
    ),
    ...(eatbid.kind === 'one' ? [mark('eatbid', 'eatbid', eatbid.rate, 'eatbid 값')] : []),
    ...(eatbid.kind === 'each'
      ? bids.flatMap(({ businessId, eatbidRate }) =>
          eatbidRate === null
            ? []
            : [
                mark(
                  `eatbid-${businessId}`,
                  'eatbid',
                  eatbidRate,
                  `${nameOf(businessId)} eatbid 값`
                )
              ]
        )
      : []),
    ...bids.flatMap(({ businessId, rate }) =>
      rate === null ? [] : [mark(`mine-${businessId}`, 'mine', rate, nameOf(businessId))]
    )
  ];
}
