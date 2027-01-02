/**
 * @module 책임: 공고지역 시도 가운데 통합 전 코드가 어느 통합 코드에 더해지는지 도형 매핑만으로 정한다. 지도의 건수와 목록의 거름이 같은 답을 써야
 * 지도에 적힌 수만큼 목록이 보인다(#1706).
 *
 * eaT는 통합 전 코드(광주·전남)와 통합 코드(전남광주)를 함께 쓰고 통합 코드의 도형은 두 도형에 걸친다. 이름이나 코드값이 아니라 선언된 도형 매핑을
 * 읽는다(AGENTS 2·6). 코드 사전과 줄의 지역 코드는 그대로이고 전국 현황판이 보이는 묶음만 합친다.
 */
import type { SidoCodeRecord } from "./national-board-reader";

/** 활성 코드의 도형이 `code`의 도형을 모두 품고 더 많으면 그 코드가 받는다. 반환은 통합 전 코드 id → 받는 코드 id다. */
export function foldedSidoHosts(codes: readonly SidoCodeRecord[]): ReadonlyMap<bigint, bigint> {
  const hosts = codes
    .filter((code) => code.active)
    .toSorted((left, right) => right.shapeKeys.length - left.shapeKeys.length || Number(left.codeValueId - right.codeValueId));
  return new Map(codes.flatMap((code) => {
    const host = hosts.find((candidate) =>
      candidate.shapeKeys.length > code.shapeKeys.length && code.shapeKeys.every((key) => candidate.shapeKeys.includes(key)));
    return code.shapeKeys.length === 0 || host === undefined ? [] : [[code.codeValueId, host.codeValueId] as const];
  }));
}
