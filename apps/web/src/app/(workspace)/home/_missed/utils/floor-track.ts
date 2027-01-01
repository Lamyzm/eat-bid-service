/**
 * @module 책임: 표 한 줄의 값 셋(내 값·eatbid 값·낙찰값)을 하한에서 떨어진 거리로 짧은 자 위에 놓는다. 하한이 줄마다 같은 자리에 서야 여러 공고를 위아래로
 * 견줄 수 있다. 자리는 그림에만 쓰고 글의 숫자는 응답 값을 그대로 쓴다.
 */
import type { ComparedAuction } from './compared-auction';

/** 하한 아래로 이만큼부터 보인다(%p). */
const BELOW = 0.75;
/** 자 전체의 폭이다(%p). 확정 시안의 폭이고, 넘는 값은 끝에 바깥을 가리키는 세모로 선다. */
const SPAN = 2.2;

/** 하한의 자리(0~1)다. 열 머리의 `하한`도 여기에 선다. */
export const FLOOR_PLACE = BELOW / SPAN;

export interface TrackDot {
  readonly tone: 'mine' | 'winning' | 'eatbid';
  readonly place: number;
  /** 하한보다 낮아 속을 비워 그린다. */
  readonly isBelowFloor: boolean;
  /** 자를 넘은 쪽이다. 자 안이면 null이다. */
  readonly beyond: 'below' | 'above' | null;
}

export interface FloorTrack {
  /** 하한에서 낙찰값까지의 폭(0~1)이다. 낙찰값을 모르면 null이다. */
  readonly room: number | null;
  /** 그리는 차례다. 뒤의 점이 앞의 점 위에 선다. */
  readonly dots: readonly TrackDot[];
}

/** @returns 하한을 모르는 공고는 견줄 기준이 없어 null이다. */
export function floorTrack({
  floor,
  winning,
  mine,
  isMineBelowFloor,
  eatbid,
  isMineWinning
}: Pick<
  ComparedAuction,
  'floor' | 'winning' | 'mine' | 'isMineBelowFloor' | 'eatbid' | 'isMineWinning'
>): FloorTrack | null {
  if (floor === null) return null;
  const from = Number(floor);
  const dot = (
    tone: TrackDot['tone'],
    rate: string | null,
    isBelowFloor: boolean
  ): readonly TrackDot[] => {
    if (rate === null) return [];
    const place = FLOOR_PLACE + (Number(rate) - from) / SPAN;
    return [
      {
        tone,
        place: Math.min(1, Math.max(0, place)),
        isBelowFloor,
        beyond: place < 0 ? 'below' : place > 1 ? 'above' : null
      }
    ];
  };
  // 낙찰값은 하한 아래일 수 없다.
  const won = dot('winning', winning, false);
  return {
    room: won[0] === undefined ? null : Math.max(0, won[0].place - FLOOR_PLACE),
    // 내 값이 낙찰값이면 낙찰 점 하나가 둘을 말한다.
    dots: [
      ...(isMineWinning ? [] : dot('mine', mine, isMineBelowFloor)),
      ...won,
      ...dot('eatbid', eatbid?.rate ?? null, eatbid?.isBelowFloor ?? false)
    ]
  };
}
