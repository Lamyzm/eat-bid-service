/**
 * @module 책임: 대본의 어느 자리를 읽고 있는지, 거기서 무엇을 누를 수 있는지 정한다. 상대의 말에 답한 뒤에는 읽던 차례로 돌아간다(#1693).
 */
import type { OperatorCallResult, OperatorCallScript } from '@/api/operator-calls';

/** `reply`는 상대의 말에 답하는 중일 때의 그 답이다. 답하는 동안에도 `step`은 읽던 차례다. */
export interface TalkPosition {
  readonly step: number;
  readonly reply: number | null;
}

export const TALK_START: TalkPosition = { step: 0, reply: null };

export type Speech =
  | {
      readonly kind: 'step';
      readonly heading: string;
      readonly text: string;
      readonly last: boolean;
    }
  | {
      readonly kind: 'reply';
      readonly heading: string;
      readonly text: string;
      /** 이 답으로 통화가 끝나면 남길 결과다. 이어서 말하는 답이면 null이다. */
      readonly result: OperatorCallResult | null;
      /** 돌아갈 차례의 번호다(1부터). */
      readonly back: number;
    };

export function stepName(index: number, title: string): string {
  return `${index + 1}. ${title}`;
}

/** 대본이 바뀌어 그 자리가 없어졌으면 첫 차례다. */
export function speechAt(script: OperatorCallScript, { step, reply }: TalkPosition): Speech {
  const answer = reply === null ? undefined : script.replies[reply];
  if (answer !== undefined) {
    return {
      kind: 'reply',
      heading: answer.heard,
      text: answer.text,
      result: answer.result,
      back: step + 1
    };
  }
  const index = script.steps[step] === undefined ? 0 : step;
  const at = script.steps[index];
  return {
    kind: 'step',
    heading: at === undefined ? '' : stepName(index, at.title),
    text: at?.text ?? '',
    last: index === script.steps.length - 1
  };
}

/** 글 아래와 상대의 말에 어떤 단추들이 섰는지다. 차례만 넘어가고 단추가 그대로면 같은 값이다. */
export function talkButtons(script: OperatorCallScript, position: TalkPosition): string {
  const speech = speechAt(script, position);
  if (speech.kind === 'reply') return `reply ${position.reply}`;
  return speech.last ? 'last-step' : 'step';
}
