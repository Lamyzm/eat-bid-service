/**
 * @module 책임: 화면 결함 막기 e2e(#1166)가 찾은 위반 열쇠를 옛 위반 목록(`screen-guard-baseline.json`)과 견줘 새 위반·사라진 열쇠를
 * 가르고, 열쇠를 화면 자료(숫자)에 흔들리지 않는 꼴로 만든다. 목록은 줄어들기만 한다(ADR 0042·0075와 같은 방식) — 늘었는지는
 * architecture gate의 `screen-guard-baseline` 검사가 기준 commit과 견준다.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const SCREEN_GUARD_BASELINE_PATH = 'apps/web/e2e/support/screen-guard-baseline.json';

/** 검사 갈래다. 갈래마다 목록이 따로라 한 갈래를 고쳐도 다른 갈래 열쇠가 섞이지 않는다. */
export type ScreenGuardRule =
  | 'pointer-cursor'
  | 'pointer-hover'
  | 'pointer-focus-visible'
  | 'shift-navigation'
  | 'shift-selection'
  | 'interaction-long-task';

export type ScreenGuardBaseline = Readonly<Record<ScreenGuardRule, readonly string[]>>;

/** 실행 위치(Playwright는 `apps/web`, 시험은 저장소 어디든)에서 위로 올라가며 목록 파일을 찾는다. */
export function screenGuardBaselineFile(start: string = process.cwd()): string {
  let directory = path.resolve(start);
  for (;;) {
    const candidate = path.join(directory, SCREEN_GUARD_BASELINE_PATH);
    if (existsSync(candidate)) return candidate;
    const parent = path.dirname(directory);
    if (parent === directory) throw new Error(`${SCREEN_GUARD_BASELINE_PATH}를 찾지 못했습니다.`);
    directory = parent;
  }
}

export function readScreenGuardBaseline(
  file: string = screenGuardBaselineFile()
): ScreenGuardBaseline {
  const data = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(data)
      .filter(([rule]) => !rule.startsWith('$'))
      .map(([rule, keys]) => [rule, Array.isArray(keys) ? keys.map(String) : []])
  ) as unknown as ScreenGuardBaseline;
}

/**
 * 화면 글에서 열쇠를 만든다. 숫자는 표본·날짜마다 바뀌므로 `#`으로 접고, 공백을 하나로 모으고, 24자에서 자른다. 같은 꼴의 단추가
 * 줄마다 반복돼도(사업장 12곳 × 공고) 열쇠는 하나다.
 */
export function guardKeyText(text: string): string {
  return text
    .replace(/\d+(?:[.,]\d+)*/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
}

export type BaselineComparison = {
  /** 목록에 없는 위반 — 실패다. 새 위반은 목록에 싣지 않고 고친다. */
  readonly fresh: readonly string[];
  /** 목록에 있는데 이번에 보이지 않은 열쇠 — 실패다. 고쳐서 사라졌으면 목록에서 지운다. */
  readonly stale: readonly string[];
  readonly kept: readonly string[];
};

/**
 * 이번 회차가 본 열쇠와 목록을 견준다. `scope`는 이번 시험이 실제로 돈 열쇠 앞머리(예: `/work|`)다 — 한 시험이 다른 화면의 열쇠를
 * 사라진 것으로 읽지 않게 그 앞머리를 가진 열쇠만 사라짐을 따진다.
 */
export function compareWithBaseline(
  found: Iterable<string>,
  baseline: readonly string[],
  scope: string
): BaselineComparison {
  const seen = new Set(found);
  const listed = new Set(baseline);
  return {
    fresh: [...seen].filter((key) => !listed.has(key)).toSorted(),
    stale: [...listed].filter((key) => key.startsWith(scope) && !seen.has(key)).toSorted(),
    kept: [...seen].filter((key) => listed.has(key)).toSorted()
  };
}

/** 비교 결과를 사람이 읽는 실패 글로 바꾼다. 비었으면 빈 글이다. */
export function describeComparison(rule: ScreenGuardRule, comparison: BaselineComparison): string {
  const lines: string[] = [];
  for (const key of comparison.fresh) lines.push(`새 위반 [${rule}] ${key}`);
  for (const key of comparison.stale)
    lines.push(
      `[${rule}] '${key}'는 더 이상 위반이 아닙니다. ${SCREEN_GUARD_BASELINE_PATH}에서 지우십시오.`
    );
  return lines.join('\n');
}

/**
 * 이번 회차가 본 위반 열쇠를 `test-results/guards/found.jsonl`에 한 줄씩 남긴다. 옛 위반 목록을 처음 싣거나 지울 열쇠를 고를 때
 * 사람이 읽는 원자료다(목록을 자동으로 고치지는 않는다 — 늘리는 길은 두지 않는다).
 */
export function recordFound(rule: ScreenGuardRule, keys: Iterable<string>): void {
  const file = path.join('test-results', 'guards', 'found.jsonl');
  mkdirSync(path.dirname(file), { recursive: true });
  for (const key of keys) appendFileSync(file, `${JSON.stringify({ rule, key })}\n`);
}
