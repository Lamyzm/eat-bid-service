/** @module 책임: 확정 시안 장부(`docs/product/design-sources.md`)를 읽어 링크마다 상태를 내고, 화면 PR 본문의 `기준 시안`·`대조 사진` 줄이 장부의 확정 시안과 그 시안을 구현과 나란히 찍은 사진을 가리키는지 판정한다. 장부의 꼴과 이 두 줄의 규칙은 함께 바뀌므로 디자인 리뷰 나머지 칸의 판정(`design-review.mjs`)과 떼어 둔다. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** 장부 경로. 화면마다 확정 와이어·고해상도 링크와 상태를 한 줄씩 둔다. */
export const LEDGER_PATH = "docs/product/design-sources.md";

export const SOURCE_LABEL = "기준 시안";
export const COMPARISON_LABEL = "대조 사진";

/**
 * 장부의 상태 칸에 오는 말. 표 줄의 마지막 칸이 이 가운데 하나로 시작해야 그 줄의 링크에 상태가 붙는다.
 * `확인 필요`를 `확정`보다 먼저 두지 않아도 되는 것은 둘의 첫 글자가 겹치지 않아서다.
 */
const LEDGER_STATES = ["확정", "후보", "폐기", "확인 필요", "시안 없음", "참고"];

/** PR 본문에 `기준 시안`으로 적을 수 있는 상태. 사장님이 답하지 않은 시안을 기준으로 삼지 않게 `확정` 하나뿐이다. */
const USABLE_STATE = "확정";

const ARTIFACT_LINK = /https:\/\/claude\.ai\/artifacts?\/([A-Za-z0-9]{10,})/gu;

/** 넓은 폭으로 보는 값. 1366 하나만 찍고 넓은 폭을 빼먹는 대조를 막는다(screen-system §4 폭 목록). */
const WIDE_WIDTH = /(?<!\d)(1920|2560|3440|3840|5120|7680)(?!\d)/u;
const PC_WIDTH = /(?<!\d)1366(?!\d)/u;

/** 사진이 어디 있는지 가리키는 말: 링크, 경로, 이미지 파일, PR에 붙인 이미지. */
const PHOTO_LOCATION = /https?:\/\/\S+|[A-Za-z]:[\\/]|[A-Za-z_][\w.-]*\/[\w.-]+|\.(png|jpe?g|webp|gif)\b|PR (본문 )?(아래 )?이미지/iu;

/** 템플릿 빈칸(`<…>`)과 줄표·말줄임만 남은 값은 비어 있는 것으로 본다. `design-review.mjs`의 같은 규칙과 맞춘다. */
function filled(value) {
  return String(value ?? "").replace(/<[^>]*>/gu, "").replace(/[\s\-—–…·.]+/gu, "").length > 0;
}

/** 글에서 claude.ai Artifact 링크의 id만 뽑는다. 판·파일 이름 같은 꼬리는 보지 않는다. */
export function artifactIds(text) {
  return [...String(text ?? "").matchAll(ARTIFACT_LINK)].map((match) => match[1]);
}

/**
 * 장부 글을 링크 id → 상태 집합으로 읽는다. 한 링크가 화면 여럿의 줄에 나오면 상태가 모두 모인다.
 * 상태는 줄의 마지막 칸만 본다 — 근거 칸의 설명 글이 우연히 "확정"을 품어도 상태로 읽지 않게 하려는 것이다.
 */
export function readLedger(text) {
  const states = new Map();
  for (const line of String(text ?? "").replace(/\r\n?/gu, "\n").split("\n")) {
    if (!/^\s*\|/u.test(line)) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    const state = LEDGER_STATES.find((candidate) => (cells.at(-1) ?? "").startsWith(candidate));
    if (!state) continue;
    for (const id of artifactIds(line)) {
      if (!states.has(id)) states.set(id, new Set());
      states.get(id).add(state);
    }
  }
  return states;
}

/** 저장소의 장부 파일을 읽는다. 파일이 없으면 null을 돌려 링크가 장부에 있는지는 보지 않는다(장부를 들이기 전 가지). */
export function loadLedger(root) {
  try {
    return readLedger(readFileSync(join(root, LEDGER_PATH), "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
}

/**
 * `기준 시안`·`대조 사진` 두 줄을 판정해 모자란 점을 글로 돌려준다. `fields`는 디자인 리뷰 절의 `라벨 → 값`이고,
 * `ledger`가 null이면 링크가 장부에 있는지는 건너뛰고 줄의 꼴만 본다.
 *
 * 대조 사진이 정말 같은 폭에서 나란히 찍혔는지는 게이트가 알 수 없어 사람이 본다. 여기서는 1366과 넓은 폭을 말하고
 * 사진의 자리를 적었는지만 본다 — 줄을 비우거나 1366 하나로 넘기지 못하게 하려는 것이다.
 */
export function judgeSourceComparison({ fields, ledger = null }) {
  const problems = [];
  const source = String(fields.get(SOURCE_LABEL) ?? "");
  const ids = artifactIds(source);
  const noSource = ids.length === 0 && /^없음/u.test(source) && filled(source.replace(/^없음/u, ""));

  if (ids.length === 0 && !noSource) {
    problems.push(
      `\`${SOURCE_LABEL}\` 줄에 장부(${LEDGER_PATH})에서 이 화면 줄의 확정 시안 링크를 적으세요. 장부에 이 화면 시안이 없을 때만 \`없음 — 까닭\`을 적습니다.`,
    );
  }
  if (ledger !== null) {
    for (const id of ids) {
      const states = ledger.get(id);
      if (!states) {
        problems.push(
          `\`${SOURCE_LABEL}\`의 https://claude.ai/artifact/${id} 가 장부(${LEDGER_PATH})에 없습니다. 기획 세션이 사장님 확정 뒤 장부에 줄을 쓴 다음에 기준으로 씁니다.`,
        );
      } else if (!states.has(USABLE_STATE)) {
        problems.push(
          `\`${SOURCE_LABEL}\`의 https://claude.ai/artifact/${id} 는 장부 상태가 \`${[...states].join("·")}\`입니다. \`확정\`인 링크만 기준으로 씁니다.`,
        );
      }
    }
  }

  const comparison = String(fields.get(COMPARISON_LABEL) ?? "");
  const notApplicable = /^해당 없음/u.test(comparison);
  if (notApplicable) {
    if (!noSource) {
      problems.push(`\`${COMPARISON_LABEL}\`의 \`해당 없음\`은 \`${SOURCE_LABEL}: 없음\`일 때만 씁니다. 기준 시안과 구현을 같은 폭에서 나란히 찍으세요.`);
    } else if (!filled(comparison.replace(/^해당 없음/u, ""))) {
      problems.push(`\`${COMPARISON_LABEL}\` 줄의 \`해당 없음\`에 까닭을 붙이세요.`);
    }
  } else if (!(PC_WIDTH.test(comparison) && WIDE_WIDTH.test(comparison) && PHOTO_LOCATION.test(comparison))) {
    problems.push(
      `\`${COMPARISON_LABEL}\` 줄에 기준 시안과 구현을 같은 폭에서 나란히 찍은 사진의 자리(링크·경로·PR 이미지)와 폭(1366과 1920 이상 하나 넘게)을 적으세요.`,
    );
  }
  return problems;
}
