/**
 * @module 책임: 전국 탭 머리 판(전국 낙찰 공고 수 답 숫자와 기간·시도로 묶지 못한 지역 한 줄)을 그린다.
 */
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { AnswerNumber } from '@/shared/ui/answer-number';
import { Card } from '@/shared/ui/card';

import type { NationalView } from '../utils/present-national';

export function NationalHead({
  view,
  periodLabel
}: {
  readonly view: NationalView;
  readonly periodLabel: string;
}) {
  return (
    <Card
      variant='kit'
      className='national-head flex-row flex-wrap items-end gap-x-10 gap-y-2 px-5 py-4'
    >
      <div>
        <h2 className='text-table font-medium text-ink-3'>
          전국 낙찰 공고 <b className='font-semibold text-ink-1'>· {periodLabel}</b>
        </h2>
        <AnswerNumber value={{ kind: 'value', number: groupDigits(view.total), unit: '건' }} />
      </div>
      <p className='text-table text-ink-3'>
        {[
          view.basis,
          view.ungroupedCount === 0
            ? null
            : `시도로 묶지 못한 지역 ${formatCount(view.ungroupedCount, '곳')}은 전체 건수에는 들어가지만 지도와 표에서는 빠져요.`
        ]
          .filter((part) => part !== null)
          .join(' · ')}
      </p>
    </Card>
  );
}
