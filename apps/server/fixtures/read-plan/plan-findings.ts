/**
 * @module 책임: `EXPLAIN (FORMAT JSON)` 계획 나무 하나를 훑어, 운영 규모에서 화면 조회를 죽이는 모양(큰 표를 색인 없이 훑기,
 * 색인 앞 열 없이 색인 전체 훑기, 큰 정렬, 화면에 못 싣는 결과 행)을 판정 열쇠로 바꾼다(ADR 0084 결정 4, #375).
 *
 * 판정은 계획의 모양과 planner 예상만 본다. 실행 시간은 CI 기계마다 흔들려 기준이 될 수 없지만, 같은 통계·같은 설정이면
 * 계획은 결정적이다.
 */

/** PostgreSQL `EXPLAIN (FORMAT JSON)`의 node 중 판정에 쓰는 열만 적는다. */
export interface PlanNode {
  readonly "Node Type": string;
  readonly "Relation Name"?: string;
  readonly Schema?: string;
  readonly "Index Name"?: string;
  readonly "Index Cond"?: string;
  readonly "Plan Rows": number;
  readonly "Plan Width": number;
  readonly Plans?: readonly PlanNode[];
}

export type PlanFindingKind = "seq-scan" | "index-without-leading-column" | "large-sort" | "large-result";

export const planFindingKinds: readonly PlanFindingKind[] = ["seq-scan", "index-without-leading-column", "large-sort", "large-result"];

export interface PlanFinding {
  readonly kind: PlanFindingKind;
  /** `schema.table`. 분할 표는 부모 이름으로 묶는다 — 해마다 새 분할이 생겨도 열쇠가 바뀌지 않게 한다. */
  readonly relation: string | null;
  readonly detail: string;
}

export interface PlanThresholds {
  /**
   * 표마다 planner가 보는 행 수. 키는 `schema.table`이고 분할 표는 자식마다 그 자식의 행 수를 쓴다. 크기 판정은 실제로 훑는
   * 물리 표로 한다 — 빈 분할(`bid_submission_2027`)을 훑는 것은 무해한데 부모 합으로 재면 큰 표 훑기로 잘못 잡힌다.
   */
  readonly relationRows: ReadonlyMap<string, number>;
  /** 이 행 수 이상인 표를 "큰 표"로 본다. */
  readonly largeRelationRows: number;
  /** 정렬 입력 예상 행이 이것 이상이면 화면 조회의 정렬이 아니라 집계 작업이다. */
  readonly largeSortRows: number;
  /** 최상위 결과 예상 행이 이것 이상이면 화면 한 장에 실을 수 없다. */
  readonly largeResultRows: number;
}

export interface PlanCatalog {
  /** 분할 자식(`core.bid_submission_2026`)을 부모(`core.bid_submission`)로 바꾼다. */
  parentOf(qualified: string): string;
  /** 색인 이름의 첫 열 이름. 식 색인이면 null이다(식은 열 이름으로 판정하지 않는다). */
  leadingColumnOf(indexName: string): string | null;
}

const indexScanTypes = new Set(["Index Scan", "Index Only Scan", "Bitmap Index Scan"]);

function isLarge(relation: string | null, thresholds: PlanThresholds): relation is string {
  return relation !== null && (thresholds.relationRows.get(relation) ?? 0) >= thresholds.largeRelationRows;
}

/**
 * B-tree는 앞 열 조건이 있어야 범위를 좁힌다. 둘째 열에만 조건이 있으면 PostgreSQL은 그 조건을 Index Cond로 적으면서도 색인
 * 전체를 읽는다 — 2026-12-08 장부 32초가 이 모양이었다(`auction_revision_attempt_pair_key`의 둘째 열 attempt로 찾기, #338).
 * planner 예상 행은 작게 나와 행 수로는 안 보이므로 조건 글자에서 앞 열을 찾는다. Index Cond는 색인 열을 왼쪽에 `(별칭.열 연산자`로 쓴다(VERBOSE).
 * text_pattern_ops 색인의 앞부분 찾기는 `~>=~`·`~<~` 범위 연산자로 적히므로 그것도 앞 열 조건이다(#321 공고번호 앞부분 찾기).
 */
function constrainsLeadingColumn(indexCond: string | undefined, leading: string | null): boolean {
  if (leading === null) return true;
  if (indexCond === undefined) return false;
  return new RegExp(String.raw`\((?:[a-z_][a-z0-9_]*\.)?${leading} (=|<|>|<=|>=|~~|~>=~|~<~|~<=~|~>~|IS)`).test(indexCond);
}

/** 실제로 훑는 물리 표(크기 판정용)와 그 부모(열쇠용). */
interface ScannedRelation {
  readonly physical: string;
  readonly relation: string;
}

function visit(node: PlanNode, heap: ScannedRelation | null, catalog: PlanCatalog, thresholds: PlanThresholds, findings: PlanFinding[]): void {
  const type = node["Node Type"];
  const physical = node["Relation Name"] === undefined ? null : `${node.Schema ?? "public"}.${node["Relation Name"]}`;
  const own = physical === null ? null : { physical, relation: catalog.parentOf(physical) };
  // Bitmap Index Scan에는 표 이름이 없다. 그 위 Bitmap Heap Scan의 표가 주인이다.
  const scanned = own ?? (type === "Bitmap Index Scan" || type === "BitmapAnd" || type === "BitmapOr" ? heap : null);
  const relation = scanned?.relation ?? null;
  const large = scanned !== null && isLarge(scanned.physical, thresholds);
  if (type === "Seq Scan" && large) {
    findings.push({ kind: "seq-scan", relation, detail: `${scanned.physical}을 처음부터 끝까지 훑는다` });
  }
  if (indexScanTypes.has(type) && large) {
    const index = node["Index Name"] ?? "?";
    if (!constrainsLeadingColumn(node["Index Cond"], catalog.leadingColumnOf(index))) {
      findings.push({ kind: "index-without-leading-column", relation, detail: `${scanned.physical}의 색인 ${index}을 앞 열 조건 없이 통째로 읽는다` });
    }
  }
  if ((type === "Sort" || type === "Incremental Sort") && (node.Plans?.[0]?.["Plan Rows"] ?? node["Plan Rows"]) >= thresholds.largeSortRows) {
    findings.push({ kind: "large-sort", relation: null, detail: `예상 ${Math.round(node.Plans?.[0]?.["Plan Rows"] ?? node["Plan Rows"])}행을 정렬한다` });
  }
  const childHeap = type === "Bitmap Heap Scan" ? scanned : heap;
  for (const child of node.Plans ?? []) visit(child, childHeap, catalog, thresholds, findings);
}

/** 계획 나무 하나의 판정 열쇠를 낸다. 같은 열쇠가 여러 번 나오면 하나로 줄인다 — waiver는 열쇠 단위로 단다. */
export function planFindings(root: PlanNode, catalog: PlanCatalog, thresholds: PlanThresholds): readonly PlanFinding[] {
  const findings: PlanFinding[] = [];
  visit(root, null, catalog, thresholds, findings);
  if (root["Plan Rows"] >= thresholds.largeResultRows) {
    findings.push({ kind: "large-result", relation: null, detail: `결과가 예상 ${Math.round(root["Plan Rows"])}행이다` });
  }
  const seen = new Set<string>();
  return findings.filter((finding) => {
    const key = findingKey(finding);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** waiver와 맞대는 열쇠다. 정렬·결과 크기는 표가 아니라 질의 전체의 성질이라 표 이름 없이 종류만 쓴다. */
export function findingKey(finding: Pick<PlanFinding, "kind" | "relation">): string {
  return finding.relation === null ? finding.kind : `${finding.kind} ${finding.relation}`;
}
