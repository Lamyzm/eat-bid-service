/**
 * @module 책임: 전국 낙찰 옅은 점의 켜고 끄기와 거름(지역·품목)을 주소에 두고 읽고 바꾼다. 화면 안 그림과 크게 보기 판은 열쇠를 나눠 쓰지 않는다 —
 * 화면 안 그림은 `bg=on`(기본 끔)만 갖고 늘 거름 없는 전국을 그리며, 판은 `bgp=off`(기본 켬)·`bgi`·`bgr`을 갖고 닫으면 지운다(#1044 리뷰).
 * 판의 기본이 켬인 까닭은 판이 넓어 바탕이 학교 점을 가리지 않아서이고, 작은 그림은 처음 보는 사람에게 점이 너무 많다.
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

const ALL_REGIONS: RegionChoice = { kind: 'all' };
const NO_ITEMS: readonly NationalItemToken[] = [];

export function useNationalFilter(big: boolean) {
  // 전국 점은 브라우저가 따로 읽으므로 학교 화면(서버)을 다시 읽지 않는다. 뒤로 가기가 거름마다 쌓이지 않게 바꿔 끼운다.
  const [search, setSearch] = useQueryStates(
    {
      bg: schoolSearchParsers.bg,
      bgp: schoolSearchParsers.bgp,
      bgi: schoolSearchParsers.bgi,
      bgr: schoolSearchParsers.bgr
    },
    { history: 'replace', shallow: true }
  );
  return {
    on: big ? search.bgp === null : search.bg === 'on',
    items: big ? search.bgi : NO_ITEMS,
    region: big ? parseRegion(search.bgr) : ALL_REGIONS,
    setOn: (next: boolean) =>
      void setSearch(big ? { bgp: next ? null : 'off' } : { bg: next ? 'on' : null }),
    setItems: (next: readonly NationalItemToken[]) =>
      void setSearch({ bgi: next.length === 0 ? null : [...orderedItems(next)] }),
    setRegion: (next: RegionChoice) => void setSearch({ bgr: regionToken(next) })
  };
}
