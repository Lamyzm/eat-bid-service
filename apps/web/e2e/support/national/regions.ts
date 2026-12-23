/** 원천 줄에서 공고지역별 건수 응답을 센다. 지도·타일·단추·진행 막대의 수가 목록과 맞는지 보는 시험도 이 셈을 쓴다. */
import type { IntakeRegionCounts, IntakeRegionsV1Response } from '@eatbid/contracts/api/v1/intake';

import {
  FIXTURE_SIDOS,
  sidoId,
  sidoReference,
  sigunguId,
  sigunguReference
} from '../../../src/app/(workspace)/home/__fixtures__/national-regions';
import type { NoticeSource, ResultSource } from './source';

type Region = NoticeSource['region'];

export interface NationalRows {
  readonly notices: readonly NoticeSource[];
  readonly results: readonly ResultSource[];
  /** 오늘 개찰하는 공고의 지역이다. */
  readonly openings: readonly Region[];
}

export interface PickedRegion {
  /** 시도와 시군구의 code value id다. null은 읽지 못한 지역이다. */
  readonly sido?: string | null;
  readonly sigungus?: readonly (string | null)[];
}

/** 고른 지역의 줄인가다. 조건을 주지 않으면 전국이다. */
export function isIn({ sido, sigungu }: Region, picked: PickedRegion): boolean {
  if (picked.sido !== undefined && (sido?.codeValueId ?? null) !== picked.sido) return false;
  return picked.sigungus?.includes(sigungu?.codeValueId ?? null) ?? true;
}

export function countIn(
  { notices, results, openings }: NationalRows,
  picked: PickedRegion,
  today: string
): IntakeRegionCounts {
  const found = results.filter(({ region }) => isIn(region, picked));
  return {
    notices: notices.filter(({ region }) => isIn(region, picked)).length,
    results: found.length,
    openings: openings.filter((region) => isIn(region, picked)).length,
    // 결과를 받은 날이 아니라 개찰한 날이 오늘인 공고다. 어제 저녁에 개찰한 결과는 세지 않는다.
    opened: found.filter(({ openedAt }) => openedAt?.startsWith(today)).length
  };
}

export function regionCounts(
  rows: NationalRows,
  today: string
): Pick<IntakeRegionsV1Response, 'totals' | 'sidos' | 'unknownRegion'> {
  return {
    totals: countIn(rows, {}, today),
    unknownRegion: countIn(rows, { sido: null }, today),
    sidos: FIXTURE_SIDOS.map((entry) => {
      const sido = sidoId(entry.code);
      return {
        sido: sidoReference(entry),
        shapeKeys: entry.shapeKeys,
        counts: countIn(rows, { sido }, today),
        unknownSigungu: countIn(rows, { sido, sigungus: [null] }, today),
        sigungus: entry.sigungus.map((sigungu) => ({
          sigungu: sigunguReference(sigungu),
          counts: countIn(rows, { sido, sigungus: [sigunguId(sigungu[0])] }, today)
        }))
      };
    })
  };
}
