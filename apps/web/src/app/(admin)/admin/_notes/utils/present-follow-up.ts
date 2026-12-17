/**
 * @module 책임: 다시 연락할 날의 화면 글 — 저장 줄의 날 칩 이름과 칩 안 날짜, 오늘이거나 지난 날의 `12-12 오늘`·`12-09 지남` — 을 만든다
 * (admin-ia spec §1.3). 저장 줄과 고객 오른쪽 칸이 같은 날을 같은 말로 쓰도록 한 곳에 둔다. 무엇을 고를 수 있는지는 `follow-up.ts`가 정한다.
 */
import { Temporal } from '@eatbid/domain';

import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { followUpPicks, pickedDate, type FollowUpPick, type FollowUpStanding } from './follow-up';

export const CHOOSE_FOLLOW_UP = '다시 연락할 날을 선택해 주세요';

/** 날 칸의 빠짐 글 id다. 날 칸과 저장 단추가 같은 글을 설명으로 가리킨다. */
export function followUpMissingId(idBase: string): string {
  return `${idBase}-follow-up-missing`;
}

const PICK_TEXT: Readonly<Record<FollowUpPick, string>> = {
  keep: '그대로',
  plus3: '3일 뒤',
  plus7: '7일 뒤',
  pick: '날짜 선택',
  // 날을 비운다. 잡힌 날이 없을 때의 `그대로`와 결과가 같아 같은 말로 부른다(업체 화면 `영업 안 함`과 헷갈리지 않게).
  clear: '정하지 않음'
};

export interface FollowUpChoiceText {
  readonly value: FollowUpPick;
  readonly label: string;
  /** 칩 안 오른쪽의 그 칩이 잡을 날이다. 날이 정해지지 않는 칩(비우기, 아직 안 고른 날짜 선택)은 없다. */
  readonly hint: string | undefined;
}

function pickLabel(pick: FollowUpPick, standing: FollowUpStanding): string {
  // 잡힌 날이 없을 때 `그대로`는 무엇을 두는지 말하지 못한다. 결과(날을 잡지 않음)로 부른다.
  if (pick === 'keep' && standing.kind === 'none') return PICK_TEXT.clear;
  return PICK_TEXT[pick];
}

function pickHint(
  pick: FollowUpPick,
  standing: FollowUpStanding,
  today: Temporal.PlainDate,
  chosen: Temporal.PlainDate | null
): string | undefined {
  switch (pick) {
    case 'keep':
      return standing.kind === 'ahead' ? dateText(standing.on, today) : undefined;
    case 'clear':
      return undefined;
    case 'plus3':
    case 'plus7':
    case 'pick': {
      const date = pickedDate(pick, today, chosen);
      return date === null ? undefined : dateText(date, today);
    }
  }
}

/** 저장 줄 날 칩의 이름과 칩 안 날짜다. 칩 순서는 `followUpPicks`가 정한다. */
export function followUpChoiceTexts(
  standing: FollowUpStanding,
  today: Temporal.PlainDate,
  chosen: Temporal.PlainDate | null
): readonly FollowUpChoiceText[] {
  return followUpPicks(standing).map((value) => ({
    value,
    label: pickLabel(value, standing),
    hint: pickHint(value, standing, today, chosen)
  }));
}

/** 오늘이거나 지난 날의 `12-12 오늘`·`12-09 지남`이다. 색에만 기대지 않게 글로도 말한다. */
export function dueDateText(on: Temporal.PlainDate, today: Temporal.PlainDate): string {
  return `${dateText(on, today)} ${Temporal.PlainDate.compare(on, today) === 0 ? '오늘' : '지남'}`;
}
