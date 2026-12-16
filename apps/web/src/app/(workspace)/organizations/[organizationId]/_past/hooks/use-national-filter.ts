/**
 * @module 책임: 전국 낙찰 옅은 점의 켜고 끄기와 거름(지역·품목)을 주소에 두고 읽고 바꾼다. 화면 안 그림은 값이 없으면 끔, 크게 보기 판은
 * 값이 없으면 켬으로 읽는다 — 판은 넓어 바탕이 학교 점을 가리지 않고, 화면 안 작은 그림은 처음 보는 사람에게 점이 너무 많다(#998 PR③).
 */
'use client';

import { useQueryStates } from 'nuqs';

import {
  type NationalItemToken,
  schoolSearchParsers
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-search';
import {
  orderedItems,
  parseRegion,
  type RegionChoice,
  regionToken
} from '../utils/national-filter';

export function useNationalFilter(big: boolean) {
  // 전국 점은 브라우저가 따로 읽으므로 학교 화면(서버)을 다시 읽지 않는다. 뒤로 가기가 거름마다 쌓이지 않게 바꿔 끼운다.
  const [search, setSearch] = useQueryStates(
    { bg: schoolSearchParsers.bg, bgi: schoolSearchParsers.bgi, bgr: schoolSearchParsers.bgr },
    { history: 'replace', shallow: true }
  );
  return {
    on: big ? search.bg !== 'off' : search.bg === 'on',
    items: search.bgi,
    region: parseRegion(search.bgr),
    /** 켜면 `on`을 싣는다. 끄면 판 안에서는 `off`를 싣고(값 없음 = 켬이라), 화면 안에서는 값을 지운다(값 없음 = 끔). */
    setOn: (next: boolean) => void setSearch({ bg: next ? 'on' : big ? 'off' : null }),
    setItems: (next: readonly NationalItemToken[]) =>
      void setSearch({ bgi: next.length === 0 ? null : [...orderedItems(next)] }),
    setRegion: (next: RegionChoice) => void setSearch({ bgr: regionToken(next) })
  };
}
