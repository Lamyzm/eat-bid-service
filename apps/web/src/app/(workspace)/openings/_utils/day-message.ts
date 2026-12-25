/** @module 책임: 그릴 공고가 하나도 없을 때 그림 자리에 쓸 문장과 다음에 누를 단추 하나를 고른다. 까닭이 여럿이면 가장 넓은 까닭부터 말한다. */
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
    areaTotal
  }: {
    readonly pane: 'picture' | 'table';
    /** 고른 지역의 이름이다. 전국이면 null이다. */
    readonly areaName: string | null;
    readonly dayTotal: number;
    readonly areaTotal: number;
  }
): DayMessage | null {
  if (view.items.length > 0 || (pane === 'table' && view.hiddenCount > 0)) return null;
  if (dayTotal === 0) return { text: '이날 개찰된 공고가 없어요', action: 'previous-day' };
  if (areaName !== null && areaTotal === 0)
    return { text: `이날 ${areaName}에서 개찰된 공고가 없어요`, action: 'whole-country' };
  if (view.hiddenCount === 0) {
    const where = areaName === null ? '' : `${areaName}에 `;
    return { text: `이날 ${where}넣은 공고가 없어요`, action: 'all-notices' };
  }
  if (view.hidden.some(({ kind }) => COMING.includes(kind)))
    return { text: '아직 나온 결과가 없어요', action: 'previous-day' };
  return { text: '그림으로 그릴 결과가 없어요', action: 'table' };
}
