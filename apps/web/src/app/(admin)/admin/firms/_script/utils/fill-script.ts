/**
 * @module 책임: 통화 대본 안의 빈자리(`{업체 이름}`)를 찾아 그 업체의 값으로 바꾼다. 통화 화면과 대본을 고치는 화면이 같은 이름의 빈자리를 쓰게 한다(#1693).
 */

/** 대본에 쓸 수 있는 빈자리다. 저장된 대본이 이 이름으로 적혀 있으므로, 이름을 바꾸면 이미 쓴 대본의 빈자리가 채워지지 않는다. */
export const SCRIPT_BLANKS = [
  '담당자 이름',
  '번호 출처',
  '업체 이름',
  '바로 다음 순위 건수',
  '가장 가까웠던 공고',
  '그 공고의 금액 차이'
] as const;
export type ScriptBlank = (typeof SCRIPT_BLANKS)[number];

/** 모르는 값은 null이다. 추측해서 채우지 않고 빈자리로 남긴다. */
export type ScriptValues = Readonly<Record<ScriptBlank, string | null>>;

export type ScriptPart =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'filled'; readonly text: string }
  /** 값을 모르거나 이름이 틀린 빈자리다. 읽는 사람이 보고 바꿔 말한다. */
  | { readonly kind: 'blank'; readonly text: string };

const BLANK = /\{([^{}]+)\}/gu;

function isBlank(name: string): name is ScriptBlank {
  return SCRIPT_BLANKS.some((blank) => blank === name);
}

/** 대본에 넣을 꼴이다: `{업체 이름}`. */
export function blankToken(blank: ScriptBlank): string {
  return `{${blank}}`;
}

export function fillScript(text: string, values: ScriptValues): readonly ScriptPart[] {
  const parts: ScriptPart[] = [];
  let from = 0;
  for (const match of text.matchAll(BLANK)) {
    if (match.index > from) parts.push({ kind: 'text', text: text.slice(from, match.index) });
    const name = (match[1] ?? '').trim();
    const value = isBlank(name) ? values[name] : null;
    parts.push(value === null ? { kind: 'blank', text: name } : { kind: 'filled', text: value });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push({ kind: 'text', text: text.slice(from) });
  return parts;
}

const UNKNOWN = Object.fromEntries(SCRIPT_BLANKS.map((blank) => [blank, null])) as ScriptValues;

/** 업체를 모른 채 대본만 보일 때다. 빈자리를 모두 이름으로 남긴다. */
export function scriptBlanks(text: string): readonly ScriptPart[] {
  return fillScript(text, UNKNOWN);
}
