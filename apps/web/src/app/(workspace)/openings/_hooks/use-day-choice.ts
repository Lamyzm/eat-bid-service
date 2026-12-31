/**
 * @module 책임: 지금 볼 날과 지역을 정한다. 처음 연 날과, 지역을 정할 때 본 목록은 붙들어 둔다 — 보는 동안 새 결과가 들어와 목록을 다시 읽어도 날짜나
 * 지역이 저절로 바뀌지 않는다(PDR-0040 결정 7).
 */
'use client';

import { useState } from 'react';

import { chooseDay, type DayChoice } from '../_utils/day-choice';
import type { DayWho } from '../_utils/day-view';
import { dayToOpen, landingDay } from '../_utils/opening-dates';
import type { OpeningLists } from './use-opening-lists';
import { useOpeningsScope } from './use-openings-scope';
import { useOpeningsSearch } from './use-openings-search';

export interface ChosenDay extends DayChoice {
  /** 주소에 날짜가 없을 때 연 날이다. */
  readonly landing: string;
}

/** @param who 화면이 보이는 범위다. 주소의 값과 다를 수 있다(사업장이 없는 계정은 늘 모든 공고다). */
export function useDayChoice(
  { dates, myDays, myDaysArePrevious }: OpeningLists,
  who: DayWho
): ChosenDay {
  const { today, landing: served } = useOpeningsScope();
  const { search } = useOpeningsSearch();
  const [landing] = useState(() => served ?? landingDay(dates.days, today));
  const day = dayToOpen(search.day, { from: dates.from, today, landing });

  const key = `${day} ${search.biz.join()}`;
  const [held, setHeld] = useState({ key, days: dates.days, myDays });
  const basis = held.key === key || myDaysArePrevious ? held : { key, days: dates.days, myDays };
  if (basis !== held) setHeld(basis);

  const asked = { area: search.area, near: search.near, who };
  return { ...chooseDay(asked, { day, today, dates, myDays, basis }), landing };
}
