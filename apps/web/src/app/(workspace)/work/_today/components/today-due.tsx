/**
 * @module 책임: 오늘 마감 답 상자 — 화면의 답 숫자 `오늘 마감 N건`과 그 옆 마감 시각 막대 자리 — 를 그린다.
 *
 * 시안의 `오늘 진행`(값 채움·eaT에 들어감) 한 줄은 확장 관측 장부 operation(#904)이 아직 없어 두지 않는다 — 셀 수 없는 숫자를 지어내지 않는다.
 */
import type { ReactNode } from 'react';

import { AnswerNumber } from '@/shared/ui/answer-number';

import type { TodayDueView } from '../utils/present-today-due';

export function TodayDue({
  view,
  bars
}: {
  readonly view: TodayDueView;
  readonly bars: ReactNode;
}) {
  return (
    // 판(`kit`) 안의 답 상자라 Card `summary`를 겹치지 않고 같은 면·반경만 쓴다(Card는 판 안에 판을 두지 않는다).
    <div
      data-slot='today-due'
      className='mx-2 mt-4 grid grid-cols-1 items-end gap-x-10 gap-y-2 rounded-summary bg-surface px-5 py-4 sm:grid-cols-[auto_minmax(0,1fr)]'
    >
      <div>
        <p className='text-table font-medium text-ink-3'>오늘 마감</p>
        <AnswerNumber value={{ kind: 'value', number: view.countText, unit: '건' }} />
      </div>
      {bars}
    </div>
  );
}
