/**
 * @module 책임: 고른 사업장의 이 학교 성적(내 값: 넣은 공고·낙찰·하한 위, eatbid 값: 값이 나온 공고·그중 낙찰)을 지난 공고와 같은 조건의 줄에서
 * 센다. 판정은 결과 화면과 같은 장부 규칙(`ownStateOf`·`eatbidStateOf`)을 서버가 줄마다 이미 내 두었다.
 */
import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

export interface RecordView {
  readonly entered: number;
  readonly won: number;
  readonly above: number;
  readonly valued: number;
  readonly eatbidWon: number;
}

export function presentRecord(rows: readonly PastRow[], businessId: string): RecordView {
  const results = rows.flatMap((row) => {
    const result = row.results[businessId];
    return result === undefined ? [] : [result];
  });
  const own = results.flatMap((result) => (result.own === null ? [] : [result.own]));
  const eatbid = results.flatMap((result) => (result.eatbid === null ? [] : [result.eatbid]));
  return {
    entered: own.length,
    won: own.filter((state) => state === 'won').length,
    above: own.filter((state) => state === 'above').length,
    valued: eatbid.length,
    eatbidWon: eatbid.filter((state) => state === 'won').length
  };
}

/** 사업장 고르기 줄 오른쪽 글에 쓰는 넣은 공고 수다. 아래 `넣은 공고 N건 중`과 같은 조건의 줄을 받아 같은 낱말에 같은 숫자를 낸다. */
export function enteredCount(rows: readonly PastRow[], businessId: string): number {
  return rows.filter((row) => row.own[businessId] !== undefined).length;
}
