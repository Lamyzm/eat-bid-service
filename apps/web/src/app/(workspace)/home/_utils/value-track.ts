/**
 * @module 책임: 공고 하나의 값들(하한·낙찰·내가 넣은 값·eatbid 값)을 낙찰값 기준의 짧은 가로 줄 위 자리로 옮긴다. 줄마다 낙찰값이 같은 자리에 서야 여러 공고를
 * 위아래로 견줄 수 있다. 여기의 자리는 그림에만 쓰고 글의 숫자는 응답 값을 그대로 쓴다.
 */
import type { OpenedNotice } from './notices';

/** 낙찰값에서 이만큼 아래부터 위까지를 보인다(%p). 대부분의 투찰이 이 안에 들고, 넘는 값은 끝에 멈춘다. */
const BELOW = 1.2;
const ABOVE = 2.4;

export interface ValueTrack {
  /** 0~100이다. 하한을 모르면 null이고 회색 자리를 그리지 않는다. */
  readonly floor: number | null;
  readonly winning: number;
  readonly mine: readonly number[];
  readonly eatbid: readonly number[];
}

function placeOf(rate: string, winning: number): number {
  const place = ((Number(rate) - (winning - BELOW)) / (BELOW + ABOVE)) * 100;
  return Math.round(Math.min(99, Math.max(1, place)) * 100) / 100;
}

/** 낙찰값을 모르는 공고(유찰·결과 모름)는 견줄 기준이 없어 줄을 그리지 않는다. */
export function valueTrack(notice: OpenedNotice): ValueTrack | null {
  if (notice.winningRate === null) return null;
  const winning = Number(notice.winningRate);
  return {
    floor: notice.floorRate === null ? null : placeOf(notice.floorRate, winning),
    winning: placeOf(notice.winningRate, winning),
    mine: notice.bids.flatMap(({ rate }) => (rate === null ? [] : [placeOf(rate, winning)])),
    eatbid: notice.eatbidRates.map((rate) => placeOf(rate, winning))
  };
}
