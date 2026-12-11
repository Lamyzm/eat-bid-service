/**
 * @module 책임: 기관별 장부 줄이 "이 사업장의 시군구 안 공고"인지 가르는 규칙 — 사업장 지역에서 시도 전체 코드를 빼고, 공고의
 * 참가제한지역이 모두 그 안인지 — 을 소유한다(PDR-0021 결정 1, #724).
 *
 * 이 판정은 학교 그림의 찬 점·연한 점에만 쓴다. 넣을 공고를 고르는 사업장 지역 판정(`BusinessAreaReader`)은 바꾸지 않는다 — 그쪽은
 * 시도 전체 코드도 넣을 수 있는 지역이다.
 */
import type { CodeReferenceRecord } from "./auction-reader";

/**
 * 시도 전체 코드는 `앞 두 자리 + 000` 꼴이다(참가제한지역 체계 하나의 소스 형식 사실, `eligibility-area-sql.ts`). 이것을 남기면
 * 경남 전체 공고에 한 번 넣은 사업장에게 경남 전체 공고가 모두 "내 시군구 안"이 되어 참여 8~19곳 무리와 44~87곳 무리가 한 모양으로
 * 섞인다(analysis-charts §2.1).
 */
function isSidoWide(area: CodeReferenceRecord): boolean {
  return area.code.endsWith("000");
}

/** 사업장 지역에서 시군구 코드만 남긴다. 순서는 받은 그대로다. */
export function businessSigungu(areas: readonly CodeReferenceRecord[]): readonly CodeReferenceRecord[] {
  return areas.filter((area) => !isSidoWide(area));
}

/**
 * 공고의 참가제한지역이 **모두** 사업장 시군구 안이면 참이다. 김해시와 다른 지역이 함께 붙은 공고는 참여가 크게 튀어서(analysis-charts
 * §2.2) 안으로 세지 않는다. 사업장 시군구가 없거나 공고 제한지역을 관측하지 못했으면 가릴 수 없어 null이다(AGENTS 3).
 */
export function withinBusinessArea(
  eligibilityAreas: readonly CodeReferenceRecord[] | null,
  sigungu: readonly CodeReferenceRecord[],
): boolean | null {
  if (sigungu.length === 0 || eligibilityAreas === null || eligibilityAreas.length === 0) return null;
  const inside = new Set(sigungu.map((area) => area.codeValueId));
  return eligibilityAreas.every((area) => inside.has(area.codeValueId));
}
