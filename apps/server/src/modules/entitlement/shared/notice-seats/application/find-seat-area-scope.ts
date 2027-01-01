/** @module 책임: 계정의 자리에 열린 공고만 고르려는 목록 조회에 넘길 참가제한지역 코드 id를 정한다(ADR 0155 결정 8). */
import { opensInSeats } from "../domain/notice-seats";
import type { NoticeSeatReader } from "./notice-seat-reader";

export class FindSeatAreaScope {
  constructor(private readonly seats: NoticeSeatReader) {}

  /**
   * 자리에 열린 공고가 가질 수 있는 참가제한지역 코드 전부다. 도 `전체` 코드처럼 여러 자리에 열리는 코드도 든다. null은 자리로 좁히지 않는다는 뜻이다.
   * 점검 계정과 자리가 없는 계정이 그렇다. 자리가 없는 계정은 값을 받지 않을 뿐이고, 목록까지 비우면 공고가 없는 것과 구분되지 않는다.
   */
  async forWorkspace(workspaceId: bigint): Promise<readonly bigint[] | null> {
    const { seats, areas } = await this.seats.readCatalog(workspaceId);
    if (seats.kind === "every-area" || seats.areaCodes.length === 0) return null;
    return areas.filter(({ code }) => opensInSeats([code], seats)).map(({ codeValueId }) => codeValueId);
  }
}
