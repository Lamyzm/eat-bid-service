/**
 * @module 책임: 전국 현황판의 첫 읽기(공고지역별 건수·수집 표지)를 주입받아 한꺼번에 실행한다. 계정과 무관한 공개 사실이라 사업장이 없거나 이용권이 끝난
 * 계정에서도 같은 답이고, 실패해도 나머지 칸은 그대로 선다.
 */
import type { IntakeRegionsV1Response, IntakeStatusV1Response } from '@/api/intake';

/** 읽은 답이다. 못 읽은 것은 null이고, 그 칸은 브라우저가 다시 부른다. */
export interface NationalFirstReads {
  readonly regions: IntakeRegionsV1Response | null;
  readonly marks: IntakeStatusV1Response | null;
}

export interface NationalDependencies {
  readonly readRegions: () => Promise<IntakeRegionsV1Response>;
  readonly readMarks: () => Promise<IntakeStatusV1Response>;
}

export async function loadNational({
  readRegions,
  readMarks
}: NationalDependencies): Promise<NationalFirstReads> {
  const [regions, marks] = await Promise.all([
    readRegions().catch(() => null),
    readMarks().catch(() => null)
  ]);
  return { regions, marks };
}
