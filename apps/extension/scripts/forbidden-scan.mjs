/** @module 책임: 확장 빌드 산출물에 eaT 제출 경로(저장 주소·입찰 단추·투찰 시도 플래그·누르기 코드)가 들어가지 않았는지 판정해 ADR 0077의 금지 경계를 빌드 실패로 지킨다. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * 모든 산출물 파일에 적용하는 규칙이다. eaT 화면 코드(EPTM300M02)에서 제출로 이어지는 이름을 골랐다.
 * - `EftPrc`는 저장 주소 `saveEftPrc*.do`, 입찰 단추 `btn_eftPrc`·`btn_reEftPrc`·`btn_impsEftPrc`, 처리 함수
 *   `fn_goEftPrc`·`fn_eftPrcs`를 한 번에 덮는다. 투찰과 무관하게 이 낱말을 쓸 일은 없다.
 * - `eftRtrcn`은 입찰취소 단추다. 취소도 같은 저장 주소와 서명을 거친다.
 * - `DO_EFT_YN`을 `Y`로 보내면 eaT가 투찰 시도로 기록한다. 조회는 `N`만 쓴다(ADR 0078 Context).
 * 문자열을 쪼개 이어 붙이면 피할 수 있으므로 이 검사는 실수를 막는 장치이지 악의를 막는 장치가 아니다.
 */
export const BUNDLE_RULES = Object.freeze([
  { id: "eat-save-endpoint", pattern: /eftprc/iu, reason: "eaT 투찰 저장 주소·입찰 단추·처리 함수 이름(EftPrc 계열)" },
  { id: "eat-cancel-button", pattern: /eftrtrcn/iu, reason: "eaT 입찰취소 단추 이름(eftRtrcn)" },
  {
    id: "eat-bid-attempt-flag",
    pattern: /DO_EFT_YN["'`]?\s*(?:[:=,]|%3D)\s*["'`]?Y(?![A-Za-z0-9_])/u,
    reason: "DO_EFT_YN 값 Y(eaT가 투찰 시도로 기록한다)",
  },
]);

/**
 * eaT 화면 안에서 도는 content script에만 적용하는 규칙이다. 격리 world와 eaT 페이지 쪽(MAIN world) 스크립트가 모두
 * `content-scripts/`에 나온다. 확장은 금액 칸 하나에 값을 넣고 사용자가 누른 공고를 열 뿐, 화면의 단추를 누르거나 폼을 제출하지 않는다(ADR 0077 결정 3).
 * 페이지 쪽 스크립트가 eaT 서버로 직접 요청을 보내지 않게 Nexacro `transaction` 호출도 막는다(#280).
 * 사용자가 열어 둔 공고 화면을 닫거나 다시 불러오면 적어 둔 금액이 사라지므로 그 둘도 막는다(ADR 0143 결정 3).
 * 사이드 패널은 우리 화면이라 자기 단추를 다루므로 대상이 아니다.
 */
export const PAGE_SCRIPT_RULES = Object.freeze([
  { id: "page-click", pattern: /\.click\s*\(/u, reason: "eaT 화면 요소를 누르는 .click()" },
  { id: "page-synthetic-pointer", pattern: /new\s+(?:Mouse|Pointer)Event\s*\(/u, reason: "eaT 화면에 합성 마우스·포인터 이벤트" },
  { id: "page-form-submit", pattern: /\.(?:requestSubmit|submit)\s*\(/u, reason: "eaT 화면의 폼 제출" },
  { id: "page-close-window", pattern: /gfn_closeMdi|\.close\s*\(/u, reason: "eaT 창을 닫는 gfn_closeMdi 계열·.close()" },
  { id: "page-reload-window", pattern: /\.reload\s*\(|set_formurl|location\.(?:replace|assign)\s*\(/u, reason: "eaT 창이나 페이지를 다시 불러오거나 바꾸는 호출" },
  { id: "page-nexacro-transaction", pattern: /\.transaction\s*\(/u, reason: "eaT 서버로 요청을 보내는 Nexacro transaction 호출" },
]);

const SCANNED_EXTENSION = /\.(?:[cm]?js|html|json|map)$/iu;
const PAGE_SCRIPT = /^content-scripts\//u;

function listFiles(root) {
  return readdirSync(root, { recursive: true })
    .map((entry) => entry.toString().replaceAll("\\", "/"))
    .filter((entry) => SCANNED_EXTENSION.test(entry) && statSync(path.join(root, entry)).isFile())
    .sort();
}

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

/** `files`는 산출물 폴더 기준 상대 경로와 내용의 쌍이다. 파일 시스템과 떼어 두어 음성 시험이 직접 부를 수 있다. */
export function scanForbidden(files) {
  const findings = [];
  for (const { path: file, text } of files) {
    const rules = PAGE_SCRIPT.test(file) ? [...BUNDLE_RULES, ...PAGE_SCRIPT_RULES] : BUNDLE_RULES;
    for (const rule of rules) {
      const match = rule.pattern.exec(text);
      if (match) findings.push({ path: file, line: lineOf(text, match.index), rule: rule.id, reason: rule.reason });
    }
  }
  return findings;
}

/** 산출물 폴더가 없거나 비면 통과가 아니라 실패다. 빌드 경로가 바뀌어 아무것도 안 훑고 초록이 되는 것을 막는다. */
export function scanOutputDirectory(root) {
  let entries;
  try {
    entries = listFiles(root);
  } catch {
    throw new Error(`확장 빌드 산출물 폴더가 없습니다: ${root}`);
  }
  if (!entries.some((entry) => /\.[cm]?js$/iu.test(entry))) throw new Error(`확장 빌드 산출물에 스크립트가 없습니다: ${root}`);
  const files = entries.map((entry) => ({ path: entry, text: readFileSync(path.join(root, entry), "utf8") }));
  return { scannedCount: files.length, findings: scanForbidden(files) };
}

export function formatFindings(findings) {
  return findings.map((item) => `- ${item.path}:${item.line} [${item.rule}] ${item.reason}`).join("\n");
}

function main() {
  const target = process.argv[2];
  if (target === undefined) {
    console.error("사용법: node scripts/forbidden-scan.mjs <빌드 산출물 폴더>");
    process.exitCode = 2;
    return;
  }
  const report = scanOutputDirectory(path.resolve(target));
  if (report.findings.length) {
    console.error(`확장 금지 검사가 실패했습니다(ADR 0077):\n${formatFindings(report.findings)}`);
    process.exitCode = 1;
    return;
  }
  console.log(`확장 금지 검사가 통과했습니다. 산출물 파일 ${report.scannedCount}개`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
