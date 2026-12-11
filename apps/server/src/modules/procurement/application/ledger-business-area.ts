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

/**
 * 사업장 지역에서 시군구 코드만 남긴다. 순서는 받은 그대로다. 지난 투찰에서 온 지역이고(`soleAreaIds`가 있고) 그 가운데 제한지역이
 * 그 코드 하나뿐인 공고에 넣은 시군구가 있으면 그것만 남긴다 — 오뚜기축산은 부산 전체·김해·양산이 함께 붙은 공고 2건에 넣었을
 * 뿐인데 양산시가 "내 시군구"가 되어 양산 학교 공고 1,321건이 모두 찬 점으로 그려졌다(#724 리뷰).
 *
 * 단독 공고에 넣은 시군구가 하나도 없으면 거르지 않는다. 광주 다섯 구처럼 시군구 여럿이 늘 함께 붙는 지역이 흔해서(표본 업체 55%의
 * 시군구가 비었다, #724 재리뷰) 그 업체들의 그림이 전부 연한 점이 되기 때문이다. 최소 건수 대신 이 규칙을 쓰는 이유는 맞출 숫자가
 * 없어서다.
 */
export function businessSigungu(
  areas: readonly CodeReferenceRecord[],
  soleAreaIds?: readonly bigint[],
): readonly CodeReferenceRecord[] {
  const sigungu = areas.filter((area) => !isSidoWide(area));
  if (soleAreaIds === undefined) return sigungu;
  const sole = new Set(soleAreaIds);
  const soleSigungu = sigungu.filter((area) => sole.has(area.codeValueId));
  return soleSigungu.length > 0 ? soleSigungu : sigungu;
}

/**
 * 공고의 참가제한지역이 하나 이상이고 **모두** 사업장 시군구 안이면 참이다. 김해시와 다른 지역이 함께 붙은 공고는 참여가 크게
 * 튀어서(analysis-charts §2.2) 안으로 세지 않는다. 사업장 시군구가 없거나 공고 제한지역을 모르면 "안"이라 말할 근거가 없어 거짓이다 —
 * 그림은 거짓을 "그 밖의 공고"로 그리고(PDR-0021 §4.1), 모름 자체는 `eligibilityAreas` null과 머리의 빈 시군구가 따로 말한다.
 * 이 칸에 null을 두면 세 가지 모름(시군구 없음·지역 미관측·제한 없음)이 한 값으로 겹친다.
 */
export function withinBusinessArea(
  eligibilityAreas: readonly CodeReferenceRecord[] | null,
  sigungu: readonly CodeReferenceRecord[],
): boolean {
  if (sigungu.length === 0 || eligibilityAreas === null || eligibilityAreas.length === 0) return false;
  const inside = new Set(sigungu.map((area) => area.codeValueId));
  return eligibilityAreas.every((area) => inside.has(area.codeValueId));
}
