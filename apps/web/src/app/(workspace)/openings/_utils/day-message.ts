/** @module 책임: 그릴 공고가 하나도 없을 때 그림 자리에 쓸 문장과 다음에 누를 단추 하나를 고른다. 까닭이 여럿이면 가장 넓은 까닭부터 말한다. */
import { UNREAD_RESULTS_TEXT } from '@/shared/lib/intake-unread';

import type { DayView } from './day-view';
import type { HiddenKind } from './opening-notice';

export type DayMessageAction = 'previous-day' | 'whole-country' | 'all-notices' | 'table';

export interface DayMessage {
  readonly text: string;
  readonly action: DayMessageAction;
}

/** 결과가 앞으로 나올 수 있는 공고다. */
const COMING: readonly HiddenKind[] = ['scheduled', 'roster-pending'];

export function dayMessage(
  view: DayView,
  {
    pane,
    areaName,
    dayTotal,
    areaTotal,
    unread
  }: {
    readonly pane: 'picture' | 'table';
    /** 고른 지역의 이름이다. 전국이면 null이다. */
    readonly areaName: string | null;
    readonly dayTotal: number;
    readonly areaTotal: number;
    /** 수집이 밀려 그날의 결과를 다 읽지 못했다. */
    readonly unread: boolean;
  }
): DayMessage | null {
  if (view.items.length > 0 || (pane === 'table' && view.hiddenCount > 0)) return null;
  const coming = view.hidden.some(({ kind }) => COMING.includes(kind));
  if (areaName !== null && dayTotal > 0 && areaTotal === 0)
    return { text: `이날 ${areaName}에서 개찰된 공고가 없어요`, action: 'whole-country' };
  // 아직 읽지 못했을 뿐이라 없다거나 안 나왔다고 하지 않는다.
  if (unread && (view.hiddenCount === 0 || coming))
    return { text: UNREAD_RESULTS_TEXT, action: 'previous-day' };
  if (dayTotal === 0) return { text: '이날 개찰된 공고가 없어요', action: 'previous-day' };
  if (view.hiddenCount === 0) {
    const where = areaName === null ? '' : `${areaName}에 `;
    return { text: `이날 ${where}넣은 공고가 없어요`, action: 'all-notices' };
  }
  if (coming) return { text: '아직 나온 결과가 없어요', action: 'previous-day' };
  return { text: '그림에 표시할 결과가 없어요', action: 'table' };
}
