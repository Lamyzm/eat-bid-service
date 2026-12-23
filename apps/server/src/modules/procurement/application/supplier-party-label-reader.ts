/**
 * @module 책임: 업체 id 여럿의 표시 라벨(가장 나중 관측 이름)을 한 번에 읽는 port를 정의한다. 낙찰 업체 순위가 센 뒤에 보일 업체의 이름만 읽는다.
 */
import type { TransactionHandle } from "../../../platform/database/unit-of-work";

export interface SupplierPartyLabelReader {
  /**
   * 업체 id마다 가장 나중에 관측한 이름이다. 이름은 정체성이 아니라 표시용이다(AGENTS 2) — 이름이 없는 업체는 null이고, 없는 id는 지도에
   * 없다. 셈과 같은 읽기 스냅샷에서 부른다.
   */
  findLabels(snapshot: TransactionHandle, supplierPartyIds: readonly bigint[]): Promise<ReadonlyMap<bigint, string | null>>;
}
