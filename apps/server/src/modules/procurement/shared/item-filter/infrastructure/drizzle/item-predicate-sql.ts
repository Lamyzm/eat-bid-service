/**
 * @module 책임: 품목 거름(`AnalysisItemFilter`)을 회차 요약 행(`summary` 별칭)에 거는 SQL 술어 하나를 소유한다 — 분석 조건, 학교 지난 회차, 자주 넣는
 * 업체가 같은 원자·같은 `품목 미확인` 정의로 거르게 한다(PDR-0007, #1245).
 */
import { sql, type SQL } from "drizzle-orm";
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";

import { textArrayLiteral } from "../../../../../../platform/database/sql-values";
import type { AnalysisItemFilter } from "../../../../application/analysis-time-series-reader";

/** 이 회차에 품목 다리 행이 하나도 없다는 술어다. `품목 미확인`의 정의가 여기 한 곳에만 있다. */
function itemBridgeAbsent(): SQL {
  return sql`not exists (
    select 1 from mart.org_round_summary_item bridge
     where bridge.build_id = summary.build_id
       and bridge.auction_attempt_id = summary.auction_attempt_id)`;
}

/**
 * 품목 술어다. **기본 술어에 있으므로 기관 점·비교 구름·겹침·밀도 전부에 같게 걸린다**(PDR-0007).
 *
 * 원자는 OR이다 — 하나라도 붙어 있으면 걸린다. 라벨 문자열이 아니라 코드로 조인하며 체계로 닫는다.
 * 코드 문자열은 여러 체계에 있을 수 있어 체계 없이 조인하면 다른 어휘의 같은 글자를 잡는다(AGENTS 2·6).
 */
export function itemPredicate(filter: AnalysisItemFilter): SQL | null {
  if (filter.kind === "all") return null;
  if (filter.kind === "unknown") return sql`and ${itemBridgeAbsent()}`;
  const matched = sql`exists (
    select 1
      from mart.org_round_summary_item bridge
      join core.code_value value on value.code_value_id = bridge.item_code_value_id
      join core.code_scheme scheme on scheme.code_scheme_id = value.code_scheme_id
     where bridge.build_id = summary.build_id
       and bridge.auction_attempt_id = summary.auction_attempt_id
       and scheme.namespace = ${CODE_SCHEME_NAMES.auctionItem}
       and value.code = any(${textArrayLiteral(filter.atoms)}::text[]))`;
  // 미확인을 함께 보려는 요청은 그 회차가 조건에 안 맞는 것이 아니라 답할 수 없는 회차임을 아는 요청이다.
  return filter.unknown ? sql`and (${matched} or ${itemBridgeAbsent()})` : sql`and ${matched}`;
}
