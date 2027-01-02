/**
 * @module 책임: eaT 참가제한지역 코드 하나가 어느 자리 지역에 드는지와, 공고 하나가 어느 자리 지역에 열리는지를 정하는 규칙을 소유한다(ADR 0152 결정 4).
 *
 * 자리에 넣는 일과 공고를 자리로 거르는 일이 이 규칙 하나를 쓴다. 두 벌이면 자리에 넣은 계정이 그 지역의 공고를 못 보는 경우가 조용히 생긴다.
 * 코드 글은 이 체계 안의 자릿수 규칙(`앞 두 자리 + 000`이 그 시도 `전체`)을 읽는 데만 쓴다. 저장과 조인은 부르는 쪽이 숫자 id로 한다.
 *
 * 값을 계산할 공고를 고르는 dataplane은 같은 규칙을 SQL로 옮겨 쓴다(`apps/dataplane/src/eatbid/core/seat_area.py`, ADR 0156 결정 14).
 * 이 규칙을 고치면 그 SQL과, 두 쪽 시험이 함께 읽는 `seat-area-cases.json`을 함께 고친다.
 */

/**
 * 시도 하나가 자리 하나인 시도의 `전체` 코드다. 서울, 부산, 대구, 인천, 광주, 대전, 울산, 제주, 세종 순이다. 이 시도의 공고는 거의 모두 구와 군을 나누지
 * 않고 열린다. 비율을 그때그때 세지 않고 적어 두는 까닭은 세는 기간에 따라 자리의 단위가 바뀌면 이미 넣은 자리의 뜻이 달라져서다.
 */
const SINGLE_SEAT_SIDOS: ReadonlySet<string> = new Set([
  "01000", "02000", "03000", "04000", "05000", "06000", "07000", "16000", "17000",
]);

/** 코드의 앞 두 자리가 말하는 시도와 다른 시도의 자리에 드는 구와 군이다. */
const SEAT_IN_OTHER_SIDO: ReadonlyMap<string, string> = new Map([
  // 전남광주 코드로 나오는 광주 다섯 구(광산구, 남구, 동구, 북구, 서구)다. 거의 모든 공고에 다섯이 함께 나오는데 다섯만 묶는 코드가 `18…`에 없다. 그래서
  // 2026년 여름 공고 일부에만 쓰인 같은 체계의 `광주/전체`가 다섯을 대표한다.
  ["18060", "05000"], ["18061", "05000"], ["18062", "05000"], ["18063", "05000"], ["18064", "05000"],
  // 옛 경북 군위군과 옛 충남 세종이다. 지금은 대구와 세종 코드로 공고가 나온다.
  ["14604", "03000"], ["11718", "17000"],
]);

/** `전체` 코드의 앞 두 자리가 말하는 시도와 실제로 덮는 시도가 다른 것이다. 전남광주 전체는 광주도 덮고, 옛 전남 전체는 전남광주의 시군이다. */
const SIDOS_COVERED_BY_WHOLE: ReadonlyMap<string, readonly string[]> = new Map([
  ["18000", ["05000", "18000"]],
  ["13000", ["18000"]],
]);

const sidoCodeOf = (areaCode: string): string => `${areaCode.slice(0, 2)}000`;

/**
 * 참가제한지역 코드가 드는 자리 지역의 코드다. 코드가 자기 자신으로 돌아오면 그 코드가 곧 자리로 고를 수 있는 지역이다(`isSeatArea`).
 * 시군구로 나누는 도의 `전체`는 자리 하나가 아니라 그 도의 모든 자리라서 null이다.
 */
export function seatAreaCodeOf(areaCode: string): string | null {
  const elsewhere = SEAT_IN_OTHER_SIDO.get(areaCode);
  if (elsewhere !== undefined) return elsewhere;
  const sido = sidoCodeOf(areaCode);
  if (SINGLE_SEAT_SIDOS.has(sido)) return sido;
  return areaCode === sido ? null : areaCode;
}

/** 계정을 넣거나 업체 목록에서 뺄 수 있는 지역이다. 도 `전체`와 다른 자리에 드는 구와 군은 아니다. */
export const isSeatArea = (areaCode: string): boolean => seatAreaCodeOf(areaCode) === areaCode;

/** `unknown`은 공고에 참가제한지역 코드가 하나도 없다는 뜻이다. 제한이 없다는 뜻이 아니므로 빈 목록과 섞지 않는다(AGENTS 3). */
export type NoticeSeatAreas =
  | { readonly kind: "unknown" }
  | { readonly kind: "known"; readonly seatAreaCodes: readonly string[] };

function opensAt(noticeAreaCode: string, seatAreaCode: string): boolean {
  const seat = seatAreaCodeOf(noticeAreaCode);
  if (seat !== null) return seat === seatAreaCode;
  return (SIDOS_COVERED_BY_WHOLE.get(noticeAreaCode) ?? [noticeAreaCode]).includes(sidoCodeOf(seatAreaCode));
}

/** `seatAreaCodes` 가운데 이 공고가 열리는 자리 지역이다. 도 `전체` 공고는 그 도의 모든 자리에 열린다. 순서는 `seatAreaCodes`를 따른다. */
export function seatAreasOfNotice(noticeAreaCodes: readonly string[], seatAreaCodes: readonly string[]): NoticeSeatAreas {
  if (noticeAreaCodes.length === 0) return { kind: "unknown" };
  return {
    kind: "known",
    seatAreaCodes: seatAreaCodes.filter((seat) => noticeAreaCodes.some((code) => opensAt(code, seat))),
  };
}

/**
 * 이 자리 지역들 가운데 하나라도 공고가 열리는가다. 지역 코드가 없는 공고는 어디에 열리는지 모르므로 열린 것으로 치지 않는다. 계정에 값을 주는 판정과
 * 한 공고의 값을 나눠 받을 계정을 고르는 판정이 같아야 해서 여기 하나만 둔다(ADR 0156).
 */
export function opensInSeatAreas(noticeAreaCodes: readonly string[], seatAreaCodes: readonly string[]): boolean {
  const areas = seatAreasOfNotice(noticeAreaCodes, seatAreaCodes);
  return areas.kind === "known" && areas.seatAreaCodes.length > 0;
}
