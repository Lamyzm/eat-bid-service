/** @module 책임: 참가제한지역 가운데 자리로 고를 수 있는 지역을 정하는 규칙을 소유한다(ADR 0152 결정 4). */

/**
 * 시도 하나를 한 자리로 세는 시도의 코드 앞 두 자리다. 서울, 부산, 대구, 인천, 대전, 울산, 제주, 세종 순이다. 2026-12-25 활성 build로 세면 이 시도의 최근 1년
 * 공고는 99% 이상이 시군구 코드 없이 시도 `전체`로 열렸고, 나머지 시도는 가장 높은 경기가 49.5%였다. 그래서 앞의 여덟을 시군구로 나누면 자리와 실제 공고가
 * 어긋난다.
 *
 * 목록을 적어 두는 까닭은 비율을 그때그때 세면 절반 근처인 시도의 자리가 build마다 바뀌어서다. 옛 광주(05)와 전남(13)은 여기에 없고 시군구 코드도
 * 없어 고를 자리가 없다. 두 지역의 공고는 전남광주(18)의 시군구 코드로 나온다.
 */
const UNDIVIDED_SIDO_PREFIXES: ReadonlySet<string> = new Set(["01", "02", "03", "04", "06", "07", "16", "17"]);

export interface SidoAreas<Area> {
  /** 그 시도 `전체` 코드다. */
  readonly all: Area;
  readonly parts: readonly Area[];
}

/** 시도 하나에서 자리로 고를 수 있는 지역이다. 시군구로 나누는 시도의 `전체`는 어느 시군구의 자리인지 말해 주지 않아 고를 수 없다. */
export function seatAreasOf<Area extends { readonly code: string }>(sido: SidoAreas<Area>): readonly Area[] {
  return UNDIVIDED_SIDO_PREFIXES.has(sido.all.code.slice(0, 2)) ? [sido.all] : sido.parts;
}
