/**
 * @module 책임: 전국 개찰 주소가 갖는 화면 상태 — 날짜 `day`, 지역 `area`, 범위 `who`, 순서 `sort`, 보는 꼴 `view`, 사업장 `biz`, 다시 보는 공고
 * `auction` — 의 이름과 읽는 법을 소유한다. 들어오는 링크는 `src/routing/openings.ts`가 같은 이름으로 만든다.
 */
import { createParser, parseAsStringLiteral } from 'nuqs/server';

import { BUSINESS_IDS_SEARCH_KEY, businessIdsParser } from '@/shared/lib/business-ids-search';

import type { AreaChoice } from './area-rules';

const DAY = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/u;
const AREA = /^(?:all|[1-9]\d{0,18})$/u;
const ID = /^[1-9]\d{0,18}$/u;

/** 다시 보는 공고가 주소에 남는 이름이다. */
export const REPLAY_SEARCH_KEY = 'auction';

const matching = (shape: RegExp) => (text: string) => (shape.test(text) ? text : null);

export const openingsSearchParsers = {
  /** KST 날짜다. 없으면 결과가 나온 가장 최근 개찰일이다. */
  day: createParser({ parse: matching(DAY), serialize: String }),
  /** 공고지역 시도의 코드값 id이거나 `all`(전국을 직접 고름)이다. 없으면 공고 수로 정한다. */
  area: createParser<NonNullable<AreaChoice>>({ parse: matching(AREA), serialize: String }),
  /** 지역을 정하지 않은 링크가 알려 주는 공고의 시도다. 읽은 뒤 주소에서 지우고, 정한 지역을 `area`에 남긴다. */
  near: createParser({ parse: matching(ID), serialize: String }),
  who: parseAsStringLiteral(['all', 'mine']).withDefault('all'),
  sort: parseAsStringLiteral(['floor', 'bidders']).withDefault('floor'),
  /** 없으면 창 너비가 정한다. 좁은 창은 표로 연다. */
  view: parseAsStringLiteral(['picture', 'table']),
  /** 비면 계정의 모든 사업장이다. */
  [BUSINESS_IDS_SEARCH_KEY]: businessIdsParser.withDefault([]),
  /** 다시 보기를 연 공고의 id다. 없으면 하루 화면이다. */
  [REPLAY_SEARCH_KEY]: createParser({ parse: matching(ID), serialize: String }),
  /** 처음부터 재생하며 열라는 링크다. 읽은 뒤 주소에서 지운다. */
  play: parseAsStringLiteral(['1'])
};
