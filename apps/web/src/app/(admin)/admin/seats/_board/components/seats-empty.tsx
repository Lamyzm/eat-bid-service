/** @module 책임: 거른 범위에 보일 지역이 하나도 없을 때 표 자리에 까닭과 다음에 할 일을 그린다(#1600). */
import { customerStateCopy } from '@eatbid/state-words';

import { Button } from '@/shared/ui/button';

import type { SeatView } from '../utils/present-seats';

const NO_MATCH = customerStateCopy('block.empty.area-search').title;

export function SeatsEmpty({
  view,
  sidoName,
  onShowEmpty
}: {
  readonly view: SeatView;
  readonly sidoName: string | null;
  readonly onShowEmpty: () => void;
}) {
  const searching = view.q.trim() !== '';
  return (
    <div className='grid h-70 content-center justify-items-center gap-3 rounded-panel bg-panel text-center'>
      <p className='text-body font-bold text-ink-1'>
        {searching
          ? NO_MATCH
          : `${sidoName === null ? '아직' : `${sidoName}에는`} 고객이 있는 지역이 없어요`}
      </p>
      {searching || view.showEmpty ? null : (
        <Button variant='outline' size='sm' onClick={onShowEmpty}>
          빈 지역도 보기
        </Button>
      )}
    </div>
  );
}
