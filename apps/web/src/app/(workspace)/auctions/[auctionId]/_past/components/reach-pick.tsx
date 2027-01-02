/** @module 책임: 지난 낙찰의 품목 창 아래에서 어느 공고까지 그릴지 — 가까운 몇 건, 읽어 둔 2년, 처음 공고부터 — 고른다. */
'use client';

import { RadioGroup, RadioGroupChip } from '@/shared/ui/radio-group';

import type { PastReach } from '../utils/past-view';

export function ReachPick({
  reach,
  texts,
  note,
  onReach
}: {
  readonly reach: PastReach;
  readonly texts: Readonly<Record<PastReach, string>>;
  /** 처음 공고까지 다 싣지 못한 학교에서만 적는다. */
  readonly note: string | null;
  readonly onReach: (reach: PastReach) => void;
}) {
  return (
    <>
      <h4 className='px-2 pt-3 pb-1.5 text-label font-bold text-ink-1'>기간</h4>
      <RadioGroup
        aria-label='기간'
        value={reach}
        onValueChange={(next) => onReach(next as PastReach)}
        className='flex w-auto flex-wrap gap-1.5 pl-2'
      >
        {REACHES.map((each) => (
          <RadioGroupChip key={each} value={each} className='h-9 px-3 text-label'>
            {texts[each]}
          </RadioGroupChip>
        ))}
      </RadioGroup>
      {note === null ? null : <p className='px-2 pt-1.5 text-table text-ink-3'>{note}</p>}
    </>
  );
}

const REACHES: readonly PastReach[] = ['few', 'window', 'whole'];
