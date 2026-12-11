/** @module 책임: 결정 문서 세 층(사장님 결정 장부·영역별 지금 규칙·ADR/PDR)의 규칙 — 부분 대체 금지, 새 ADR 길이·영역, ADR과 지금 규칙의 동반 변경, 지금 규칙의 숫자 베끼기·근거 꼬리표, 장부 항목 꼴, 결정 문서와 코드의 분리 — 를 판정한다(ADR 0119). */
import path from "node:path";

export const LEDGER = "docs/product/owner-decisions.md";
export const RULES_DIRECTORY = "docs/rules";

/**
 * 영역과 그 영역의 지금 규칙 한 장이다. `null`인 영역은 아직 장이 없고, 그 영역의 지금 규칙은 AGENTS.md나
 * `docs/architecture/`가 맡는다. 장을 새로 만들면 여기 경로를 채워 동반 변경 검사를 켠다.
 */
export const AREAS = {
  값: `${RULES_DIRECTORY}/value.md`,
  이용권: null,
  수집: null,
  화면: null,
  운영: null,
  "작업 방식": null,
};

/**
 * 이 번호부터의 ADR·PDR이 새 규칙(영역 머리말·길이 상한)을 받는다. 그 앞의 기록은 고치는 순간 부분 대체 금지만 받는다 —
 * 옛 기록에 영역을 소급해 다는 대량 수정을 하지 않으려는 것이다(AGENTS 12, ADR 0042의 변경 범위 원칙).
 */
export const NEW_RULES_FROM = { ADR: 119, PDR: 32 };
export const NEW_RECORD_MAX_LINES = 150;
export const RULES_PAGE_MAX_LINES = 200;

// 머리말에서 부분 대체를 선언하는 꼴이다. 본문의 역사 서술("0090 결정 10을 0118이 바꿨다")은 막지 않는다.
const PARTIAL_HEADER_KEY = /^- Superseded-in-part-by:/mu;
const PARTIAL_PHRASE = /(일부(를)? 대체|만 대체|부분 대체|결정 \d+[^\n]{0,60}대체|조항[^\n]{0,30}대체)/u;
// 지금 규칙에 시각·cron을 베끼면 코드가 바뀔 때 문서만 남는다. 시각은 코드 위치로 가리킨다.
const CLOCK_TIME = /(?<![\d.])(?:[01]?\d|2[0-3]):[0-5]\d(?![\d:])/u;
const CRON = /(?:^|[\s`"'])(?:[\d*/,-]+\s+){4}[\d*/,-]+(?=$|[\s`"'])/u;
const RULE_LINE = /^(\d+\.\d+)\s/u;
const EVIDENCE_TAG = /\[((?:OD-\d{8}-\d+|ADR \d{4}|PDR \d{4})(?:\s*·\s*(?:OD-\d{8}-\d+|ADR \d{4}|PDR \d{4}))*)\]/u;
const LEDGER_ENTRY = /^### (OD-\d{8}-\d+) — \S/u;
const LEDGER_FIELDS = ["날짜", "영역", "원문", "한 줄", "반영", "상태"];

function isDecisionDocument(file) {
  return (
    file === LEDGER ||
    file.startsWith(`${RULES_DIRECTORY}/`) ||
    /^docs\/(?:adr|product\/decisions)\/\d{4}-[^/]+\.md$/u.test(file)
  );
}

function recordOf(file) {
  const match = file.match(/^docs\/(adr|product\/decisions)\/(\d{4})-[^/]+\.md$/u);
  if (!match) return null;
  return { kind: match[1] === "adr" ? "ADR" : "PDR", number: Number.parseInt(match[2], 10) };
}

function headerBlock(source) {
  const lines = source.split("\n");
  const start = lines.findIndex((line) => line.startsWith("- "));
  if (start < 0) return "";
  let end = start;
  while (end < lines.length && (lines[end].startsWith("- ") || lines[end].startsWith("  "))) end += 1;
  return lines.slice(start, end).join("\n");
}

function ledgerIds(source) {
  const ids = new Set();
  for (const line of source.split("\n")) {
    const match = line.match(LEDGER_ENTRY);
    if (match) ids.add(match[1]);
  }
  return ids;
}

/** 장부 항목은 번호·제목 머리와 여섯 칸을 갖고, 번호는 한 번만 쓴다. */
function inspectLedger(source, report) {
  const lines = source.split("\n");
  const seen = new Set();
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(LEDGER_ENTRY);
    if (!match) {
      if (/^### OD-/u.test(lines[index])) report(LEDGER, `장부 머리 '${lines[index]}'는 '### OD-YYYYMMDD-n — 제목' 꼴이어야 합니다.`);
      continue;
    }
    if (seen.has(match[1])) report(LEDGER, `장부 번호 ${match[1]}가 두 번 나옵니다.`);
    seen.add(match[1]);
    const body = [];
    for (let next = index + 1; next < lines.length && !lines[next].startsWith("#"); next += 1) body.push(lines[next]);
    const missing = LEDGER_FIELDS.filter((field) => !body.some((line) => line.startsWith(`- ${field}:`)));
    if (missing.length) report(LEDGER, `${match[1]}에 칸이 없습니다: ${missing.join(", ")}`);
  }
}

/** 지금 규칙 한 장: 길이, 시각·cron 베끼기 금지, 규칙 줄마다 근거 꼬리표, 꼬리표가 가리키는 기록이 실제로 있는지. */
function inspectRulesPage(file, source, { ledger, recordNumbers, report }) {
  const lines = source.split("\n");
  if (lines.length > RULES_PAGE_MAX_LINES)
    report(file, `지금 규칙 한 장은 ${RULES_PAGE_MAX_LINES}줄 이하입니다(지금 ${lines.length}줄). '왜'는 ADR로 보내세요.`);
  let inFence = false;
  lines.forEach((line, index) => {
    if (/^\s*(?:```|~~~)/u.test(line)) inFence = !inFence;
    const where = `${index + 1}줄`;
    if (CLOCK_TIME.test(line) || CRON.test(line))
      report(file, `${where}: 시각·cron을 베끼지 말고 그 값을 가진 코드 위치를 적으세요('시각: infra/...yaml').`);
    if (inFence) return;
    const rule = line.match(RULE_LINE);
    if (!rule) return;
    const tag = line.match(EVIDENCE_TAG);
    if (!tag) {
      report(file, `${where}: 규칙 ${rule[1]}에 근거 꼬리표 [OD-… · ADR NNNN]가 없습니다.`);
      return;
    }
    for (const reference of tag[1].split("·").map((part) => part.trim())) {
      if (reference.startsWith("OD-")) {
        if (!ledger.has(reference)) report(file, `${where}: 장부에 ${reference}가 없습니다.`);
      } else if (!recordNumbers.has(reference)) report(file, `${where}: ${reference} 문서가 없습니다.`);
    }
  });
}

/**
 * 판정한다. `sources`는 저장소의 Markdown 전체이고, `changedPaths`는 merge-base 이후 바뀐 모든 경로다(코드 포함).
 * `changedPaths`가 없으면(감사 모드) 변경 범위 규칙은 건너뛰고 전체 규칙만 본다.
 */
export function inspectDecisionDocs({ sources, changedPaths }) {
  const violations = [];
  const report = (file, message) => violations.push({ path: file, message });
  const changed = changedPaths ? [...changedPaths].map((file) => file.replaceAll("\\", "/")) : null;
  const changedSet = new Set(changed ?? []);

  const recordNumbers = new Set();
  for (const file of sources.keys()) {
    const record = recordOf(file);
    if (record) recordNumbers.add(`${record.kind} ${String(record.number).padStart(4, "0")}`);
  }
  const ledgerSource = sources.get(LEDGER);
  const ledger = ledgerSource ? ledgerIds(ledgerSource) : new Set();
  if (ledgerSource) inspectLedger(ledgerSource, report);
  for (const [file, source] of sources) {
    if (file.startsWith(`${RULES_DIRECTORY}/`) && path.posix.basename(file) !== "README.md")
      inspectRulesPage(file, source, { ledger, recordNumbers, report });
  }

  if (!changed) return violations;

  for (const file of changed) {
    const record = recordOf(file);
    const source = sources.get(file);
    if (!record || source === undefined) continue;
    const header = headerBlock(source);
    // 내려진 기록은 역사라 머리말의 옛 부분 대체 문장을 그대로 둔다. 내리는 변경이 그 문장을 고치게 하지 않는다.
    const retired = /^- Status:\s*(Superseded|Deprecated)\b/mu.test(header);
    if (!retired && (PARTIAL_HEADER_KEY.test(header) || PARTIAL_PHRASE.test(header)))
      report(file, "부분 대체는 쓰지 않습니다. 옛 기록을 통째로 Superseded로 내리고 살아남는 규칙은 지금 규칙 한 장에 둡니다(ADR 0119).");
    if (record.number < NEW_RULES_FROM[record.kind]) continue;
    const lineCount = source.split("\n").length;
    if (lineCount > NEW_RECORD_MAX_LINES)
      report(file, `새 ${record.kind}는 ${NEW_RECORD_MAX_LINES}줄 이하입니다(지금 ${lineCount}줄). 결정 하나만 담고 조사는 issue에 두세요.`);
    const area = header.match(/^- Area:\s*(.+)$/mu)?.[1]?.trim();
    if (!area || !(area in AREAS)) {
      report(file, `머리말에 '- Area:'가 필요합니다(${Object.keys(AREAS).join(" | ")}).`);
      continue;
    }
    const page = AREAS[area];
    if (page && !changedSet.has(page))
      report(file, `${area} 영역의 결정을 바꿨으면 같은 변경에서 지금 규칙 ${page}도 고쳐야 합니다.`);
  }

  // 결정 문서는 영역 기획 세션이 쓰고 구현은 다른 PR이 한다 — 결정과 구현을 한 PR에 섞으면 쓰는 사람이 다시 늘어난다.
  const decisions = changed.filter(isDecisionDocument);
  const code = changed.filter((file) => !file.endsWith(".md") && !file.startsWith("docs/"));
  if (decisions.length && code.length)
    report(
      decisions[0],
      `결정 문서(${decisions.slice(0, 3).join(", ")})와 코드(${code.slice(0, 3).join(", ")})를 한 변경에 섞지 않습니다. 결정은 docs/ 가지의 PR로 따로 내세요.`,
    );
  return violations;
}
