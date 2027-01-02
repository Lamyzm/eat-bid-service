/** @module 책임: 이 학교의 지난 공고에서 낙찰값과 하한을 아는 것을 오래된 것부터 세우고, 이 공고의 사업장마다의 값을 그림에 찍을 점으로 바꾼다. */
import type { OrganizationRoundsV1Response } from '@eatbid/contracts/api/v1/organizations';

import { ownFace } from '@/entities/own-value/utils/own-value';
import type { PastNotice, PlaceMark, PlaceValue } from '@/entities/value-place/utils/place-plot';
import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { withoutPercent } from '@/shared/lib/number-format';

import { kstDayOf } from '@/app/(workspace)/work/_utils/day-text';
import type { OwnLine } from '@/app/(workspace)/work/_utils/notice-own';

/** 점의 자리만 숫자로 셈한다. 적는 글은 서버 글 그대로다. */
const placeOf = (text: string): PlaceValue => ({ text, at: Number(text) });

/** 하한율이 같은 공고만 물은 답이다. 회차의 차례는 약속되어 있지 않아 개찰 시각으로 세운다. */
export function pastNotices({ rounds }: OrganizationRoundsV1Response): readonly PastNotice[] {
  return rounds
    .toSorted((a, b) => instantMilliseconds(a.openedAt) - instantMilliseconds(b.openedAt))
    .flatMap(({ auctionId, openedAt, floor, outcome }) => {
      if (floor === null || outcome.state !== 'awarded' || outcome.winning === null) return [];
      const [, month, day] = kstDayOf(openedAt).split('-').map(Number);
      return [
        {
          key: auctionId,
          month: month ?? 0,
          monthDay: `${month}월 ${day}일`,
          floor: placeOf(floor.rate.value),
          win: placeOf(outcome.winning.rate.value)
        }
      ];
    });
}

export const lineKey = ({ businessId }: OwnLine): string => businessId ?? 'all';

/** 넣은 사업장은 넣은 값, 아니면 추천을 찍는다. 값을 모르거나 없으면 찍지 않는다. */
export function ownMarks(lines: readonly OwnLine[]): readonly PlaceMark[] {
  return lines.flatMap((line) => {
    const { isEntered, main } = ownFace(line.own, false);
    return main.kind === 'value'
      ? [
          {
            key: lineKey(line),
            rate: placeOf(withoutPercent(main.percent)),
            isOffer: !isEntered
          }
        ]
      : [];
  });
}
