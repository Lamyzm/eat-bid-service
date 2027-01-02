/** @module 책임: 결정 화면이 화면 문자열에 두면 안 되는 판단 대행·반사실 어휘의 규칙 목록과 검사 대상 파일 판별을 소유한다. */
import path from "node:path";

/**
 * `docs/product/decision-support.md` §9 금지 목록과 EAT-236의 반사실 주어 규칙이다. 규칙은 렌더된 문장이 아니라
 * 소스의 문자열·JSX 텍스트를 보므로 주석은 대상이 아니다 — 주석은 왜 금지인지 설명하려고 그 낱말을 쓸 수 있다.
 * "이 값이면"은 손잡이 값을 가리키는 제목이라 홀로 서면 통과하고, 그 뒤에 낙찰 횟수가 붙는 문형만 잡는다.
 */
export const DECISION_VOCABULARY_RULES = Object.freeze([
  { rule: "expected-award", pattern: /기대\s*낙찰/u, reason: "`기대낙찰`은 금지 어휘다(decision-support §9)." },
  {
    rule: "counterfactual-award-count",
    pattern: /이\s*값이면\s*\d+\s*회\s*낙찰/u,
    reason: "`이 값이면 N회 낙찰`은 내가 들어가 명단이 달라진 세계를 센 수다(decision-support §9, EAT-236).",
  },
  {
    rule: "counterfactual-subject",
    pattern: /(?:썼|냈|넣었|했)다면|(?:였|았|었)을\s*(?:회차|경우|때)/u,
    reason: "사용자 값이 주어인 반사실 서술이다. 주어는 과거 회차여야 한다(EAT-236).",
    // 사장님이 2026-12-17에 값 모델 성적의 정본 문구로 정한 '이 값을 넣었다면 낙찰' 하나만 뺀다(#1049, ui-words 쓰는 말).
    // 그 숫자는 다른 업체 투찰과 예정가격을 그대로 둔 재생이라 '명단이 달라진 세계'를 세지 않는다고 밝힌 자리에서만 쓴다.
    // 문형째 정확히 맞을 때만 빼고, 같은 글의 다른 반사실 문형('그때 넣었다면' 등)은 그대로 잡는다.
    // 홈·결과의 `eatbid 값이었다면 낙찰` 숫자 아래 설명 `같은 공고에 지금의 eatbid 값을 넣었다면`도 같은 재생을 말하는 확정 문구라
    // 그 문형째만 뺀다(PDR-0035 결정 8, #1177). 주어는 사용자 값이 아니라 eatbid 값이다.
    // 투찰 기록 한 장의 제목 `eatbid 값으로 넣었다면`도 같은 재생을 말하는 확정 문구다(#1737, ADR 0163).
    allowed: [
      /이\s*값을\s*넣었다면\s*낙찰/gu,
      /같은\s*공고에\s*지금의\s*eatbid\s*값을\s*넣었다면/gu,
      /eatbid\s*값으로\s*넣었다면/gu,
    ],
  },
  // 추천 투찰가·추천값은 근거와 함께 내는 판단 재료로 경계 안에 들어와 여기서 뺐다(ADR 0062). 남은 것은 근거 없이
  // 자리를 좋다고 단정하거나 확률처럼 들리게 하는 어휘다.
  {
    rule: "unsupported-judgement",
    pattern: /안전\s*구간|적정\s*구간|유리한\s*구간|잘\s*나온\s*구간|AI\s*정답|낙찰\s*가능성/u,
    reason: "안전·적정·유리한 구간, AI 정답, 낙찰 가능성은 근거 없는 판단 대행 어휘다(decision-support §9).",
  },
]);

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".mts", ".cts"]);

export function isTypeScriptSource(filePath) {
  return SOURCE_EXTENSIONS.has(path.extname(filePath)) && !filePath.endsWith(".d.ts");
}

/** 시험과 fixture는 금지 문구를 반례로 적어야 하므로 대상이 아니다. */
export function isTestOrFixture(filePath) {
  const normalized = filePath.replace(/\\/g, "/");
  return /\.(?:test|spec)\.[cm]?tsx?$/u.test(normalized) || /\/__fixtures__\//u.test(normalized) || /\/e2e\//u.test(normalized);
}

export function normalizedPath(repoRoot, filePath) {
  return path.relative(repoRoot, filePath).replace(/\\/g, "/");
}
