/** @module 책임: 고치는 중인 통화 대본의 값을 만들고, 빈자리를 글 안에 넣고, 두 대본 가운데 나중에 저장한 것을 고른다(#1693). */
import type {
  OperatorCallResult,
  OperatorCallScript,
  OperatorCallScriptRevision
} from '@/api/operator-calls';

export interface StepDraft {
  readonly title: string;
  readonly text: string;
}

export interface ReplyDraft {
  readonly heard: string;
  readonly text: string;
  readonly result: OperatorCallResult | null;
}

export interface ScriptDraft {
  readonly steps: StepDraft[];
  readonly replies: ReplyDraft[];
}

export const EMPTY_STEP: StepDraft = { title: '', text: '' };
export const EMPTY_REPLY: ReplyDraft = { heard: '', text: '', result: null };

/** 처음 쓰는 대본은 빈 차례 하나로 시작한다. 차례가 없는 대본은 저장할 수 없다. */
export function scriptDraft(script: OperatorCallScript | null): ScriptDraft {
  return script === null
    ? { steps: [EMPTY_STEP], replies: [] }
    : { steps: [...script.steps], replies: [...script.replies] };
}

export interface Inserted {
  readonly text: string;
  /** 넣은 글 바로 뒤다. 이어서 적을 자리다. */
  readonly caret: number;
}

/** 고른 글 자리에 넣는다. 넣어서 길이를 넘기면 넣지 않는다. */
export function insertText(
  text: string,
  at: { readonly start: number; readonly end: number },
  added: string,
  limit: number
): Inserted | null {
  const next = text.slice(0, at.start) + added + text.slice(at.end);
  return next.length > limit ? null : { text: next, caret: at.start + added.length };
}

/** 대본의 번호는 저장할 때마다 커진다. */
export function newerRevision(
  one: OperatorCallScriptRevision | null,
  other: OperatorCallScriptRevision | null
): OperatorCallScriptRevision | null {
  if (one === null || other === null) return one ?? other;
  return BigInt(one.changeId) >= BigInt(other.changeId) ? one : other;
}
