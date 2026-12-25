/** @module 책임: 펼친 지도 아래에 마지막 수집 시각을 쓴다. 수집이 늦으면 그 자리에서 어느 시각까지 반영했는지 말한다. */
'use client';

import { CollectedAt } from '@/app/(workspace)/home/_components/collected-at';
import { useIntakeMarks } from '@/app/(workspace)/home/_hooks/use-intake-marks';
import { collectedText } from '../utils/collected-text';

export function CollectedNote() {
  const text = collectedText(useIntakeMarks());
  return (
    <p
      data-slot='collected-note'
      className='flex flex-wrap gap-x-3 text-label text-tile-sub tabular-nums'
    >
      {text.kind === 'late'
        ? text.sentence
        : text.times.map((time) => (
            <span key={time.noun}>
              <CollectedAt {...time} />
            </span>
          ))}
    </p>
  );
}
