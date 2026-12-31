/** @module 책임: 공고 하나의 옆에 설 말 — 기초금액이나 개찰 시각, 결과, 넣은 사업장 수, 값이 없는 까닭 — 과 그 말의 색을 정한다. */
import { formatCount, formatWonAmount } from '@/shared/lib/number-format';
import { customerStateCopy } from '@eatbid/state-words';

import { timeText } from '@/app/(workspace)/home/_utils/kst-text';
import { comingDayName, kstDayOf } from '@/app/(workspace)/home/_utils/national-days';
import { RESULT_LABEL } from '@/app/(workspace)/home/_utils/notices';
import type { DayResult, LineNotice, ValueState } from './day-notices';

export const NOT_YET = customerStateCopy('value.not-yet', { schoolName: '' }).label ?? '';
export const NO_PASS = customerStateCopy('value.pass-waiting').label ?? '';
/** 값을 내지 않는 하한율의 공고다. 지금은 88%뿐이다(ADR 0089 결정 7). */
export const FLOOR_88 = '하한율 88%';
export const NOT_OFFERED = '값 없음';

/** 품목 옆에 적는 사실 하나다. `label`은 자리가 좁은 화면에서 빼는 앞말이다. */
export interface NoticeFact {
  readonly label: string | null;
  readonly text: string;
}

/** 아직 넣을 수 있으면 기초금액이고, 마감했으면 `11:00 개찰`이다. 시각 줄은 마감으로 묶여 있어 마감한 공고의 개찰 시각은 여기서만 말한다. */
export function noticeFact(
  { isOpen, baseAmount, opensAt }: Pick<LineNotice, 'isOpen' | 'baseAmount' | 'opensAt'>,
  today: string
): NoticeFact | null {
  if (isOpen)
    return baseAmount === null ? null : { label: '기초금액', text: formatWonAmount(baseAmount) };
  if (opensAt === null) return null;
  const day = kstDayOf(opensAt);
  const name = day === today ? '' : `${comingDayName(day, today)} `;
  return { label: null, text: `${name}${timeText(opensAt)} 개찰` };
}

export interface NoticeWord {
  readonly text: string;
  readonly tone: 'won' | 'mine' | 'eatbid' | 'quiet';
}

/** 결과의 이름이다. 낙찰하지 못했어도 하한 위면 순위로 말한다. */
export function resultWord({ result, rank }: DayResult): NoticeWord {
  const text = result === 'above-floor' && rank !== null ? `${rank}등` : RESULT_LABEL[result];
  return { text, tone: result === 'won' ? 'won' : 'quiet' };
}

/** 값이 없는 까닭이다. 값이 있거나 아직 모르면 null이다. */
export function absentWord(state: ValueState | null): string | null {
  switch (state) {
    case 'floor-rate-excluded':
      return FLOOR_88;
    case 'not-computed':
      return NOT_YET;
    case 'not-offered':
      return NOT_OFFERED;
    default:
      return null;
  }
}

/** 공고 하나에 지금 할 말이다: 결과, 넣은 사업장 수, 값이 없는 까닭 차례다. 할 말이 없으면 null이다. */
export function noticeWord(notice: LineNotice, isMany: boolean): NoticeWord | null {
  if (notice.result !== null) return resultWord(notice.result);
  if (notice.bids.length > 0)
    return {
      text: isMany ? `넣음 ${formatCount(notice.bids.length, '곳')}` : '넣음',
      tone: 'mine'
    };
  const absent = absentWord(notice.valueState);
  return absent === null ? null : { text: absent, tone: 'quiet' };
}
